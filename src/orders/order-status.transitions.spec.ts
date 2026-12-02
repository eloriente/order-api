import { canTransition } from './order-status.transitions';
import { OrderStatus } from './schemas/order.schema';

const { PENDING, PAID, SHIPPED, CANCELLED } = OrderStatus;

describe('order status transitions', () => {
  // Las únicas transiciones válidas. Todo lo demás debe estar prohibido.
  const allowed: [OrderStatus, OrderStatus][] = [
    [PENDING, PAID],
    [PENDING, CANCELLED],
    [PAID, SHIPPED],
    [PAID, CANCELLED],
  ];

  // Las 16 parejas posibles (4 x 4), con el resultado esperado de cada una
  const allStatuses = Object.values(OrderStatus);
  const matrix = allStatuses.flatMap((from) =>
    allStatuses.map(
      (to) =>
        [from, to, allowed.some(([f, t]) => f === from && t === to)] as const,
    ),
  );

  it.each(matrix)('%s -> %s is allowed: %s', (from, to, expected) => {
    expect(canTransition(from, to)).toBe(expected);
  });

  it.each([SHIPPED, CANCELLED])('%s is a final state', (from) => {
    allStatuses.forEach((to) => expect(canTransition(from, to)).toBe(false));
  });

  it.each(allStatuses)('does not allow staying in the same state (%s)', (s) => {
    expect(canTransition(s, s)).toBe(false);
  });

  it('cannot go back to PENDING from any state', () => {
    allStatuses.forEach((from) =>
      expect(canTransition(from, PENDING)).toBe(false),
    );
  });
});
