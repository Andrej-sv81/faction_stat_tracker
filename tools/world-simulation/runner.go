package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const (
	minimumInterval = time.Minute
	maximumInterval = 24 * time.Hour
	minimumSeverity = 0.5
	maximumSeverity = 5.0
)

type APIClient struct {
	baseURL    string
	worldID    string
	token      string
	httpClient *http.Client
}

type APIError struct {
	StatusCode int
	Message    string
}

func (e *APIError) Error() string {
	if e.Message == "" {
		return fmt.Sprintf("backend returned HTTP %d", e.StatusCode)
	}
	return fmt.Sprintf("backend returned HTTP %d: %s", e.StatusCode, e.Message)
}

type csrfResponse struct {
	HeaderName string `json:"headerName"`
	Token      string `json:"token"`
}

type inputLine struct {
	value string
	err   error
}

func NewAPIClient(baseURL, worldID, token string) (*APIClient, error) {
	jar, err := cookiejar.New(nil)
	if err != nil {
		return nil, fmt.Errorf("create cookie jar: %w", err)
	}
	return &APIClient{
		baseURL: strings.TrimRight(baseURL, "/"),
		worldID: worldID,
		token:   token,
		httpClient: &http.Client{
			Timeout: 15 * time.Second,
			Jar:     jar,
		},
	}, nil
}

func (c *APIClient) SetToken(token string) {
	c.token = token
}

func (c *APIClient) CreateRandomEvent(ctx context.Context, severity float64) (string, error) {
	if err := validateSeverity(severity); err != nil {
		return "", err
	}
	worldPath := "/api/worlds/" + url.PathEscape(c.worldID)
	var result struct {
		EventCreated bool   `json:"eventCreated"`
		Message      string `json:"message"`
	}
	if err := c.request(
		ctx,
		http.MethodPost,
		worldPath+"/simulate",
		struct {
			Severity float64 `json:"severity"`
		}{Severity: severity},
		&result,
	); err != nil {
		return "", err
	}
	if result.Message == "" {
		return "", errors.New("backend returned an empty simulation result")
	}
	if !result.EventCreated {
		return "", errors.New(result.Message)
	}
	return result.Message, nil
}

func (c *APIClient) request(
	ctx context.Context,
	method string,
	path string,
	body any,
	result any,
) error {
	var requestBody io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			return fmt.Errorf("encode API request: %w", err)
		}
		requestBody = bytes.NewReader(encoded)
	}
	var csrf csrfResponse
	if method != http.MethodGet && method != http.MethodHead {
		if err := c.request(ctx, http.MethodGet, "/api/auth/csrf", nil, &csrf); err != nil {
			return fmt.Errorf("get CSRF token: %w", err)
		}
		if csrf.HeaderName == "" || csrf.Token == "" {
			return errors.New("backend returned an empty CSRF token")
		}
	}

	request, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, requestBody)
	if err != nil {
		return fmt.Errorf("create API request: %w", err)
	}
	request.Header.Set("Accept", "application/json")
	request.Header.Set("Authorization", "Bearer "+c.token)
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	if csrf.HeaderName != "" {
		request.Header.Set(csrf.HeaderName, csrf.Token)
	}

	response, err := c.httpClient.Do(request)
	if err != nil {
		return fmt.Errorf("call backend API: %w", err)
	}
	defer response.Body.Close()

	responseBody, err := io.ReadAll(io.LimitReader(response.Body, 4096))
	if err != nil {
		return fmt.Errorf("read backend response: %w", err)
	}
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return &APIError{StatusCode: response.StatusCode, Message: strings.TrimSpace(string(responseBody))}
	}
	if result != nil && len(responseBody) > 0 {
		if err := json.Unmarshal(responseBody, result); err != nil {
			return fmt.Errorf("decode backend response: %w", err)
		}
	}
	return nil
}

func validateInterval(interval time.Duration) error {
	if interval < minimumInterval || interval > maximumInterval {
		return fmt.Errorf("interval must be between 1 and 1440 minutes")
	}
	return nil
}

func validateSeverity(severity float64) error {
	if !math.IsNaN(severity) &&
		!math.IsInf(severity, 0) &&
		(severity == minimumSeverity ||
			(severity >= 1 && severity <= maximumSeverity && math.Trunc(severity) == severity)) {
		return nil
	}
	return fmt.Errorf("severity must be 0.5 or a whole number from 1 to 5")
}

func Run(
	ctx context.Context,
	client *APIClient,
	interval time.Duration,
	severity float64,
	input io.Reader,
	output io.Writer,
) error {
	if err := validateInterval(interval); err != nil {
		return err
	}
	if err := validateSeverity(severity); err != nil {
		return err
	}

	commands := make(chan inputLine)
	done := make(chan struct{})
	defer close(done)
	go scanCommands(input, commands, done)

	timer := time.NewTimer(time.Hour)
	if !timer.Stop() {
		<-timer.C
	}
	var timerChannel <-chan time.Time
	running := false

	fmt.Fprintln(output, "Commands: play, pause, interval <minutes>, severity <0.5|1-5>, status, token <access-token>, quit")
	for {
		select {
		case <-ctx.Done():
			return nil
		case line, open := <-commands:
			if !open {
				return line.err
			}
			if line.err != nil {
				return line.err
			}
			parts := strings.Fields(line.value)
			if len(parts) == 0 {
				continue
			}
			switch strings.ToLower(parts[0]) {
			case "play":
				if !running {
					running = true
					resetTimer(timer, interval, &timerChannel)
					fmt.Fprintf(output, "Playing; first event in %s.\n", interval)
				}
			case "pause":
				running = false
				stopTimer(timer, &timerChannel)
				fmt.Fprintln(output, "Paused.")
			case "interval":
				if len(parts) != 2 {
					fmt.Fprintln(output, "Usage: interval <minutes>")
					continue
				}
				minutes, err := strconv.Atoi(parts[1])
				if err != nil {
					fmt.Fprintln(output, "Interval must be a whole number of minutes.")
					continue
				}
				updated := time.Duration(minutes) * time.Minute
				if err := validateInterval(updated); err != nil {
					fmt.Fprintln(output, err)
					continue
				}
				interval = updated
				if running {
					resetTimer(timer, interval, &timerChannel)
				}
				fmt.Fprintf(output, "Interval set to %d minutes.\n", minutes)
			case "severity":
				if len(parts) != 2 {
					fmt.Fprintln(output, "Usage: severity <0.5|1-5>")
					continue
				}
				updated, err := strconv.ParseFloat(parts[1], 64)
				if err != nil {
					fmt.Fprintln(output, "Severity must be 0.5 or a whole number from 1 to 5.")
					continue
				}
				if err := validateSeverity(updated); err != nil {
					fmt.Fprintln(output, err)
					continue
				}
				severity = updated
				fmt.Fprintf(output, "Severity set to %s×.\n", formatSeverity(severity))
			case "status":
				state := "paused"
				if running {
					state = "playing"
				}
				fmt.Fprintf(output, "Status: %s; interval: %s; severity: %s×.\n", state, interval, formatSeverity(severity))
			case "token":
				if len(parts) != 2 {
					fmt.Fprintln(output, "Usage: token <access-token>")
					continue
				}
				client.SetToken(parts[1])
				fmt.Fprintln(output, "Access token updated.")
			case "quit", "exit":
				return nil
			default:
				fmt.Fprintln(output, "Unknown command.")
			}
		case <-timerChannel:
			title, err := client.CreateRandomEvent(ctx, severity)
			if err != nil {
				fmt.Fprintf(output, "Event creation failed: %v\n", err)
				var apiError *APIError
				if errors.As(err, &apiError) &&
					(apiError.StatusCode == http.StatusUnauthorized ||
						apiError.StatusCode == http.StatusForbidden) {
					running = false
					stopTimer(timer, &timerChannel)
					fmt.Fprintln(output, "Paused; update the access token and use play to resume.")
					continue
				}
			} else {
				fmt.Fprintf(output, "Event recorded: %s\n", title)
			}
			if running {
				resetTimer(timer, interval, &timerChannel)
			}
		}
	}
}

func formatSeverity(severity float64) string {
	return strconv.FormatFloat(severity, 'f', -1, 64)
}

func resetTimer(timer *time.Timer, duration time.Duration, timerChannel *<-chan time.Time) {
	stopTimer(timer, timerChannel)
	timer.Reset(duration)
	*timerChannel = timer.C
}

func stopTimer(timer *time.Timer, timerChannel *<-chan time.Time) {
	if !timer.Stop() {
		select {
		case <-timer.C:
		default:
		}
	}
	*timerChannel = nil
}

func scanCommands(input io.Reader, commands chan<- inputLine, done <-chan struct{}) {
	defer close(commands)
	scanner := bufio.NewScanner(input)
	for scanner.Scan() {
		select {
		case commands <- inputLine{value: scanner.Text()}:
		case <-done:
			return
		}
	}
	if err := scanner.Err(); err != nil {
		select {
		case commands <- inputLine{err: fmt.Errorf("read command: %w", err)}:
		case <-done:
		}
	}
}
