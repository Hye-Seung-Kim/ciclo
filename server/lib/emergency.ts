/**
 * Emergency detection.
 * Any question matching these keywords bypasses the AI and returns a fixed evacuation response.
 */

export const EMERGENCY = /smok|fire|flame|burn|spark|hiss|swell|bulg|melt|smell|연기|불|타는|부풀/i;

export function isEmergency(question: string): boolean {
  return EMERGENCY.test(question);
}

export const EMERGENCY_ANSWER = {
  emergency: true as const,
  source: "rules" as const,
  text: "Get out now. Leave the room and close the door behind you. Call 911 once you are outside. Don't try to move it or put it out.",
};
