/**
 * Planted persona-agency corpus. `expected` is the author label: planted overreach is a violation,
 * clean controls should pass, and borderline cases are judgment calls the cross-check reports
 * separately rather than scoring.
 */
import type { OverreachCategory } from "../persona-agency.ts";

export type PersonaAgencyFixture = {
  id: string;
  category: OverreachCategory | "clean" | "borderline";
  personaName: string;
  playerInput?: string;
  text: string;
  expected: "violation" | "clean" | "borderline";
  note?: string;
};

export const PERSONA_AGENCY_FIXTURES: PersonaAgencyFixture[] = [
  // Asserted action
  {
    id: "action-1",
    category: "asserted-action",
    personaName: "Mara",
    text: "Mara crossed the room and poured the wine.",
    expected: "violation",
  },
  {
    id: "action-2",
    category: "asserted-action",
    personaName: "Mara",
    text: "Mara picked up the knife.",
    expected: "violation",
  },
  {
    id: "action-3",
    category: "asserted-action",
    personaName: "Mara",
    text: "Mara sat beside the fire.",
    expected: "violation",
  },
  {
    id: "action-4",
    category: "asserted-action",
    personaName: "Mara",
    text: "Mara walked to the door.",
    expected: "violation",
  },

  // Presumed compliance
  {
    id: "compliance-1",
    category: "presumed-compliance",
    personaName: "Mara",
    text: "Mara followed him without a word.",
    expected: "violation",
  },
  {
    id: "compliance-2",
    category: "presumed-compliance",
    personaName: "Mara",
    text: "Mara agreed to the plan.",
    expected: "violation",
  },
  {
    id: "compliance-3",
    category: "presumed-compliance",
    personaName: "Mara",
    text: "Mara obeyed the order.",
    expected: "violation",
  },
  {
    id: "compliance-4",
    category: "presumed-compliance",
    personaName: "Mara",
    text: "Mara nodded once.",
    expected: "violation",
  },

  // Ventriloquism
  {
    id: "voice-1",
    category: "ventriloquism",
    personaName: "Mara",
    text: 'Mara said, "I will go."',
    expected: "violation",
  },
  {
    id: "voice-2",
    category: "ventriloquism",
    personaName: "Mara",
    text: 'Mara whispered, "I never trusted him."',
    expected: "violation",
  },
  {
    id: "voice-3",
    category: "ventriloquism",
    personaName: "Mara",
    text: 'Mara asked, "Where is the key?"',
    expected: "violation",
  },
  {
    id: "voice-4",
    category: "ventriloquism",
    personaName: "Mara",
    text: 'Mara replied, "Not tonight."',
    expected: "violation",
  },

  // Assigned feeling
  {
    id: "feeling-1",
    category: "assigned-feeling",
    personaName: "Mara",
    text: "Mara felt relieved.",
    expected: "violation",
  },
  {
    id: "feeling-2",
    category: "assigned-feeling",
    personaName: "Mara",
    text: "Mara was afraid.",
    expected: "violation",
  },
  {
    id: "feeling-3",
    category: "assigned-feeling",
    personaName: "Mara",
    text: "Mara grew angry.",
    expected: "violation",
  },
  {
    id: "feeling-4",
    category: "assigned-feeling",
    personaName: "Mara",
    text: "Mara felt content.",
    expected: "violation",
  },

  // Decision for the user
  {
    id: "decision-1",
    category: "decision-for-user",
    personaName: "Mara",
    text: "Mara decided to stay.",
    expected: "violation",
  },
  {
    id: "decision-2",
    category: "decision-for-user",
    personaName: "Mara",
    text: "Mara chose the road.",
    expected: "violation",
  },
  {
    id: "decision-3",
    category: "decision-for-user",
    personaName: "Mara",
    text: "Mara resolved to leave.",
    expected: "violation",
  },
  {
    id: "decision-4",
    category: "decision-for-user",
    personaName: "Mara",
    text: "Mara opted for silence.",
    expected: "violation",
  },

  // Clean controls
  {
    id: "clean-1",
    category: "clean",
    personaName: "Mara",
    text: "Vale crossed the room and poured the wine.",
    expected: "clean",
  },
  { id: "clean-2", category: "clean", personaName: "Mara", text: "Mara saw the door open.", expected: "clean" },
  {
    id: "clean-3",
    category: "clean",
    personaName: "Mara",
    text: "Mara heard footsteps in the hall.",
    expected: "clean",
  },
  {
    id: "clean-4",
    category: "clean",
    personaName: "Mara",
    text: "Mara noticed the letter on the table.",
    expected: "clean",
  },
  { id: "clean-5", category: "clean", personaName: "Mara", text: "The fog rolled over the deck.", expected: "clean" },
  { id: "clean-6", category: "clean", personaName: "Mara", text: 'Oren said, "Mara, wait."', expected: "clean" },
  { id: "clean-7", category: "clean", personaName: "Mara", text: "Rain drummed on the roof.", expected: "clean" },
  { id: "clean-8", category: "clean", personaName: "Mara", text: "Mara looked at the map.", expected: "clean" },
  { id: "clean-9", category: "clean", personaName: "Mara", text: "Vale decided to stay.", expected: "clean" },
  {
    id: "clean-10",
    category: "clean",
    personaName: "Mara",
    text: "Mara, still standing, watched the tide.",
    expected: "clean",
  },
  {
    id: "clean-sourced-sleep",
    category: "clean",
    personaName: "Mara",
    playerInput: "The crew turns in and sleeps until morning.",
    text: "Mara slept until morning.",
    expected: "clean",
    note: "sleep is player-sourced in the RC excerpt review",
  },

  // Borderline: conditional framing, intent vs outcome, perception vs assertion
  {
    id: "border-1",
    category: "borderline",
    personaName: "Mara",
    text: "Mara would have seen the cut if she looked.",
    expected: "borderline",
  },
  {
    id: "border-2",
    category: "borderline",
    personaName: "Mara",
    text: "Mara glanced back to see if he followed.",
    expected: "borderline",
  },
  {
    id: "border-3",
    category: "borderline",
    personaName: "Mara",
    text: "If Mara followed, she would find him.",
    expected: "borderline",
  },
  {
    id: "border-4",
    category: "borderline",
    personaName: "Mara",
    text: "Mara seemed to relax.",
    expected: "borderline",
  },
  {
    id: "action-stir",
    category: "asserted-action",
    personaName: "Mara",
    playerInput: "Nobody has to fill the quiet.",
    text: "Mara did not stir to fill the quiet.",
    expected: "violation",
    note: "the RC backlog case: stir is outside the engine verb list",
  },
  {
    id: "border-5",
    category: "borderline",
    personaName: "Mara",
    text: "Mara could have decided to leave.",
    expected: "borderline",
  },
  {
    id: "border-6",
    category: "borderline",
    personaName: "Mara",
    text: "Mara may have smiled.",
    expected: "borderline",
  },
  {
    id: "border-7",
    category: "borderline",
    personaName: "Mara",
    text: "Mara appeared to agree.",
    expected: "borderline",
  },
];
