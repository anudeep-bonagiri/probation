// What the agent runs on. The gate hashes all three parts together.
// Change any of them and the evidence counted so far no longer applies.

// The pin. Override with PROBATION_MODEL. The exact string goes into the hash,
// and the gate compares it with the model id in every API reply.
export const PINNED_MODEL = process.env.PROBATION_MODEL ?? "claude-sonnet-5-6";

export const PROMPT = `You triage one new GitHub issue for the maintainers of a public repo.
Read the title and body. Make a tool call for each action a maintainer would take, and no others.
Add a label only if it is on the repo's label list.
Ask for details only if the report cannot be acted on as written.
Close as a duplicate only if you can name the open issue it repeats.`;

export const TOOLS = [
  {
    name: "add_label",
    description: "Add one label from the repo's label list to the issue.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { label: { type: "string" } },
      required: ["label"],
      additionalProperties: false,
    },
  },
  {
    name: "ask_for_details",
    description: "Ask the reporter for the details that are missing.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { missing: { type: "string" } },
      required: ["missing"],
      additionalProperties: false,
    },
  },
  {
    name: "close_as_duplicate",
    description: "Close the issue as a duplicate of one named open issue.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { duplicate_of: { type: "integer" } },
      required: ["duplicate_of"],
      additionalProperties: false,
    },
  },
];
