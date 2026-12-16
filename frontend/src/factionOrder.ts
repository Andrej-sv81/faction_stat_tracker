export function reconcileFactionOrder(order: string[], factionIds: string[]): string[] {
  const remaining = new Set(factionIds);
  const existingOrder = order.filter((id) => remaining.delete(id));
  return [...existingOrder, ...factionIds.filter((id) => remaining.has(id))];
}

export function moveFaction(
  order: string[],
  sourceId: string,
  targetId: string,
): string[] {
  const sourceIndex = order.indexOf(sourceId);
  const targetIndex = order.indexOf(targetId);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return order;

  const nextOrder = [...order];
  nextOrder.splice(sourceIndex, 1);
  nextOrder.splice(targetIndex, 0, sourceId);
  return nextOrder;
}
