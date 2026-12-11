/**
 * Emergency detection — server entry point.
 * The word list lives in src/lib/emergency.ts so it is shared with the client.
 */
export { isEmergency, EMERGENCY_PATTERN as EMERGENCY } from "../../src/lib/emergency.ts";

export const EMERGENCY_ANSWER = {
  emergency: true as const,
  source: "rules" as const,
  text: "Get out now. Leave the room and close the door behind you. Call 911 once you are outside. Don't try to move it or put it out.",
};
