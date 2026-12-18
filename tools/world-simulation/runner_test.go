package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestAPIClientTriggersBackendRandomSimulationWithCSRF(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		writer.Header().Set("Content-Type", "application/json")
		switch request.URL.Path {
		case "/api/auth/csrf":
			http.SetCookie(writer, &http.Cookie{Name: "XSRF-TOKEN", Value: "csrf-123", Path: "/"})
			_, _ = writer.Write([]byte(`{"headerName":"X-XSRF-TOKEN","token":"csrf-123"}`))
		case "/api/worlds/world-1/simulate":
			if request.Method != http.MethodPost {
				t.Errorf("method = %q, want POST", request.Method)
			}

			if request.Header.Get("Authorization") != "Bearer access-token" {
				t.Errorf("missing bearer token: %q", request.Header.Get("Authorization"))
			}
			cookie, err := request.Cookie("XSRF-TOKEN")
			if err != nil || cookie.Value != "csrf-123" {
				t.Errorf("missing CSRF cookie: %v", err)
			}
			if request.Header.Get("X-XSRF-TOKEN") != "csrf-123" {
				t.Errorf("missing CSRF header: %q", request.Header.Get("X-XSRF-TOKEN"))
			}
			var body struct {
				Severity float64 `json:"severity"`
			}
			if err := json.NewDecoder(request.Body).Decode(&body); err != nil {
				t.Errorf("decode simulation request: %v", err)
			} else if body.Severity != 0.5 {
				t.Errorf("severity = %v, want 0.5", body.Severity)
			}
			_, _ = writer.Write([]byte(`{"eventCreated":true,"message":"House Veyr"}`))
		default:
			http.NotFound(writer, request)
		}
	}))
	defer server.Close()

	client, err := NewAPIClient(server.URL, "world-1", "access-token")
	if err != nil {
		t.Fatal(err)
	}
	message, err := client.CreateRandomEvent(context.Background(), 0.5)
	if err != nil {
		t.Fatalf("CreateRandomEvent returned error: %v", err)
	}
	if message != "House Veyr" {
		t.Fatalf("message = %q", message)
	}
}

func TestRunSupportsPausePlayAndIntervalCommands(t *testing.T) {
	var output bytes.Buffer
	client, err := NewAPIClient("http://localhost:8080", "world-1", "test-token")
	if err != nil {
		t.Fatal(err)
	}

	err = Run(
		context.Background(),
		client,
		time.Minute,
		1.0,
		strings.NewReader("interval 2\nseverity 0.5\nstatus\nplay\npause\nquit\n"),
		&output,
	)
	if err != nil {
		t.Fatalf("Run returned error: %v", err)
	}

	for _, expected := range []string{
		"Interval set to 2 minutes.",
		"Severity set to 0.5×.",
		"Status: paused; interval: 2m0s; severity: 0.5×.",
		"Playing; first event in 2m0s.",
		"Paused.",
	} {
		if !strings.Contains(output.String(), expected) {
			t.Errorf("output missing %q:\n%s", expected, output.String())
		}
	}
}

func TestValidateIntervalRequiresOneTo1440Minutes(t *testing.T) {
	for _, interval := range []time.Duration{0, time.Minute * 1441} {
		if err := validateInterval(interval); err == nil {
			t.Errorf("validateInterval(%s) should fail", interval)
		}
	}
	if err := validateInterval(time.Minute); err != nil {
		t.Errorf("validateInterval(%s) returned error: %v", time.Minute, err)
	}
}

func TestValidateSeverityAcceptsHalfOrWholeLevels(t *testing.T) {
	for _, severity := range []float64{0, 0.75, 1.5, 5.5, 6} {
		if err := validateSeverity(severity); err == nil {
			t.Errorf("validateSeverity(%v) should fail", severity)
		}
	}
	for _, severity := range []float64{0.5, 1, 5} {
		if err := validateSeverity(severity); err != nil {
			t.Errorf("validateSeverity(%v) returned error: %v", severity, err)
		}
	}
}
