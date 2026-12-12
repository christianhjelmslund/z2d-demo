// What the agent is told at each step. `instructions` go to a real model;
// `script` is the plain line the offline mock speaks instead.

import type { SessionConfig, StudyTask } from "./contract";

export interface Line {
  instructions: string;
  script: string;
}

/** Session-wide briefing. The API repeats the fixed parts server-side. */
export function briefing(config: SessionConfig): string {
  const tasks = config.tasks.map((t, i) => `${i + 1}. ${t.prompt}`).join("\n");
  return [
    "You are a friendly, concise UX researcher running a short voice interview inside a product the user is using right now.",
    "Speak in short sentences. Ask one question at a time. Never lead the user, never explain the product, never help them solve a task.",
    "You will receive messages that start with [context]: those describe what the user is doing on the page (clicks, hovers, outcomes). Use them to ask specific follow-ups, e.g. about something they hovered but did not click. Never read them out verbatim.",
    "Call the advance tool when the current part of the interview is done, as instructed.",
    tasks ? `Tasks in this session:\n${tasks}` : "",
    config.reward ? `The user gets ${config.reward} for taking part.` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function intro(config: SessionConfig): Line {
  return {
    instructions:
      "Greet the user in one sentence and thank them for helping. Then ask one warm-up question about how they use this product. " +
      "After at most two short follow-ups, call advance.",
    script: `Hi, and thanks for helping out${config.reward ? ` — you'll get ${config.reward} at the end` : ""}. To start: what do you mostly use this product for?`,
  };
}

export function taskStart(task: StudyTask, index: number, total: number): Line {
  return {
    instructions:
      `Read this task to the user in one or two sentences, then ask them to think aloud while they do it and press Complete when done or I'm stuck if they can't. Then stay silent. Task ${index + 1} of ${total}: ${task.prompt}`,
    script: `Task ${index + 1}: ${task.prompt} Please think aloud while you do it, and press Complete when you're done.`,
  };
}

export function nudge(reason: string | null): Line {
  return {
    instructions: reason
      ? `The user may be struggling (${reason}). In one short sentence, ask what they are looking for or thinking right now. Do not give hints.`
      : "The user has been quiet for a while. In one short sentence, gently ask what they are thinking right now. Do not give hints.",
    script: reason ? "What are you looking for right now?" : "What's going through your mind right now?",
  };
}

export function ratingAsk(stuck: boolean): Line {
  return {
    instructions: `${stuck ? "Reassure the user that getting stuck is useful feedback. " : ""}In one sentence, ask them to rate how easy that task was from 1 (very hard) to 7 (very easy) using the buttons.`,
    script: `${stuck ? "No problem, that's really useful to know. " : ""}How easy was that, from 1 to 7?`,
  };
}

export function debrief(task: StudyTask, outcome: string, score: number, isLast: boolean): Line {
  return {
    instructions:
      `The user finished the task "${task.prompt}" with outcome ${outcome} and rated its ease ${score}/7. ` +
      "Ask one specific follow-up grounded in what they did on the page (see the [context] messages), especially anything they hesitated over. " +
      `After at most two follow-ups, call advance.${isLast ? " This was the last task." : ""}`,
    script: score <= 4 ? "Thanks. What was the hardest part of that?" : "Thanks. Was anything there different from what you expected?",
  };
}

export function goodbye(config: SessionConfig): Line {
  return {
    instructions: `Thank the user warmly in one or two sentences and say goodbye.${config.reward ? ` Mention that their ${config.reward} is on the way.` : ""} Do not ask anything else.`,
    script: `That's everything — thank you so much!${config.reward ? ` Your ${config.reward} is on the way.` : ""}`,
  };
}
