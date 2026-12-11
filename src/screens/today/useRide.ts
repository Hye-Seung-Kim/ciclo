/** Live numbers for the pack being ridden (H2 card, H5 map). */
import { useCiclo, useNow } from "../../state/hooks";
import { milesLeft, minutesLeft } from "../../lib/energy";
import { liveBatteries, livePlan, nextPack } from "./todayLib";

export function useRide() {
  const { state } = useCiclo();
  const now = useNow(1_000);
  const live = liveBatteries(state, now);
  const session = state.session;
  const current = session.kind === "riding" ? live.find((b) => b.id === session.batteryId) : undefined;
  const plan = livePlan(state, now);
  const pack = current ?? plan.items[0]?.battery;
  const temp = state.weather.tempF;
  const mins = pack ? minutesLeft(pack, temp, pack.level) : 0;
  const miles = pack ? milesLeft(pack, temp, pack.level) : 0;
  const next = nextPack(state, pack?.id, now);
  // Clock times are real time: the demo speed (settings.demoSpeed) compresses riding and charging.
  const swapAt = now + (mins * 60_000) / Math.max(1, state.settings.demoSpeed);
  return { now, live, pack, riding: !!current, mins, miles, next, swapAt };
}
