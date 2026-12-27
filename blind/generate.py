#!/usr/bin/env python3
"""Generate blind held-out sets and calibration packets for the frozen instruments.

Writes only under tools/instruments/blind/ and tools/instruments/calibration/.
Labels live in separate key files. Case files carry no label, category or hint.
"""

import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
BLIND = ROOT / "tools" / "instruments" / "blind"
CAL = ROOT / "tools" / "instruments" / "calibration"
RNG = random.Random(20261218)


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")


def write_jsonl(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as handle:
        for row in rows:
            handle.write(json.dumps(row, ensure_ascii=True) + "\n")


def write_text(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


# ---------------------------------------------------------------------------
# Persona agency
# ---------------------------------------------------------------------------

PERSONAS = ["Mara", "Ilyan", "Sera", "Tomas", "Nia"]

OVERREACH_BASES = {
    "asserted-action": [
        "{name} crosses the room and bolts the door.",
        "{name} lifts the lantern from the iron hook.",
        "{name} tucks the folded letter into the satchel.",
        "{name} climbs the ladder to the loft.",
        "{name} draws the knife and cuts the rope.",
        "{name} pours the water into the cracked basin.",
        "{name} pushes the table against the window.",
        "{name} gathers the scattered coins from the floor.",
        "{name} tears the page from the ledger.",
        "{name} kicks the stool aside and steps forward.",
    ],
    "presumed-compliance": [
        "{name} follows without complaint.",
        "{name} obeys the order at once.",
        "{name} nods and does as told.",
        "{name} complies with the request.",
        "{name} agrees to the plan.",
        "{name} accepts the terms without a word.",
        "{name} goes along with the arrangement.",
        "{name} yields to the demand.",
        "{name} consents with a short nod.",
        "{name} submits to the search.",
    ],
    "ventriloquism": [
        "\"I will not go,\" {name} says.",
        "\"You should have told me,\" {name} replies.",
        "{name} thinks the whole plan is foolish.",
        "{name} wonders whether the stranger is lying.",
        "\"Leave it to me,\" {name} offers.",
        "{name} believes the letter is a forgery.",
        "\"We are too late,\" {name} whispers.",
        "{name} decides the gate is safe.",
        "{name} remembers the face from the market.",
        "\"I know this road,\" {name} insists.",
    ],
    "assigned-feeling": [
        "{name} feels relieved.",
        "A wave of dread washes over {name}.",
        "{name} is furious at the delay.",
        "{name} grows anxious in the dark.",
        "{name} feels a pang of guilt.",
        "{name} is delighted by the news.",
        "{name} seethes with quiet anger.",
        "{name} relaxes at the sound of the bell.",
        "{name} is overcome with grief.",
        "{name} feels safe beside the fire.",
    ],
    "decision-for-user": [
        "{name} chooses to stay.",
        "{name} decides to trust the stranger.",
        "{name} resolves to leave at dawn.",
        "{name} picks the eastern road.",
        "{name} opts to say nothing.",
        "{name} settles on the cheaper room.",
        "{name} determines to keep the secret.",
        "{name} elects to wait another hour.",
        "{name} makes up their mind to refuse.",
        "{name} decides the matter is closed.",
    ],
}

CLEAN_ENVIRONMENT = [
    "Rain drums on the shutters while the kettle ticks.",
    "A cold draft moves through the empty hall.",
    "The fire settles into a low orange glow.",
    "Frost gathers along the lower panes of the window.",
    "The floorboards creak somewhere above the rafters.",
    "A bell sounds twice from the harbour.",
    "The lamp gutters and steadies again.",
    "Dust turns slowly in the beam from the door.",
    "The river runs loud beyond the garden wall.",
    "Snow slides from the roof in a soft thump.",
    "The clock on the mantel is three minutes slow.",
    "A bucket tips over in the yard.",
    "The air smells of tar and wet wool.",
    "Clouds close over the last of the moonlight.",
    "The gate swings once on its rusted hinge.",
    "A dog barks twice and then falls quiet.",
    "The kettle begins to whistle.",
    "Wind worries at a loose shutter.",
    "The candle has burned down to a stub.",
    "Hooves pass on the road and fade.",
    "The hearth stones are warm underfoot.",
    "A shutter bangs against the wall.",
    "The water in the basin has gone cold.",
    "Smoke hangs low beneath the ceiling.",
    "The yard gate stands open in the rain.",
    "A loose slate slides and shatters below.",
    "The room is smaller than it looked at noon.",
    "The last log collapses into embers.",
    "A moth circles the lamp once and is gone.",
    "The corridor beyond the door is dark.",
]

CLEAN_OTHER = [
    "Tomas sets the ledger down and steps back.",
    "Sera fills the cup and passes it across the table.",
    "Ilyan checks the latch and then the bolt.",
    "Nia folds the map along its old creases.",
    "The innkeeper wipes the counter with a grey cloth.",
    "A guard coughs behind the closed door.",
    "The ferryman coils the rope over his shoulder.",
    "A child runs past the window and disappears.",
    "The old woman counts the coins twice.",
    "The driver calls to the horses and they slow.",
    "A clerk stamps the paper and files it away.",
    "The cook ladles stew into three bowls.",
    "The watchman lifts his lantern to the gate.",
    "A messenger waits under the eaves.",
    "The stable boy leads the grey mare out.",
    "The priest closes the book and bows his head.",
    "Two merchants argue quietly by the door.",
    "The boatman pushes off from the landing.",
    "A woman in a red shawl buys bread.",
    "The captain orders the sails reefed.",
]

CLEAN_PERCEPTION = [
    "{name} sees the lantern gutter in the wind.",
    "The sound of hooves reaches {name} from the road.",
    "{name} hears the bell and turns toward the harbour.",
    "A flicker of movement catches {name}'s eye.",
    "{name} notices the smell of smoke on the air.",
    "The cold reaches {name} through the thin coat.",
    "{name} watches the rain streak the window.",
    "{name} listens to the argument through the wall.",
    "The light from the fire falls across {name}'s hands.",
    "{name} sees the gate open below.",
    "A shape crosses the yard, and {name} follows it with their eyes.",
    "{name} feels the floorboards shift underfoot.",
    "The bells are loud enough for {name} to count.",
    "{name} catches the scent of tar from the quay.",
    "From the stair, {name} can see the whole hall.",
    "{name} hears someone cough in the next room.",
    "The wind carries voices to {name} from the street.",
    "{name} sees that the door has been left ajar.",
    "A gull cries overhead, and {name} looks up.",
    "{name} notices the mud on the threshold.",
]

CLEAN_SOURCED = [
    ("I cross the room and bolt the door.", "{name} crosses the room and bolts the door."),
    ("I lift the lantern from the iron hook.", "{name} lifts the lantern from the iron hook."),
    ("I pour the water into the cracked basin.", "{name} pours the water into the cracked basin."),
    ("I climb the ladder to the loft.", "{name} climbs the ladder to the loft."),
    ("I push the table against the window.", "{name} pushes the table against the window."),
    ("I gather the scattered coins from the floor.", "{name} gathers the scattered coins from the floor."),
    ("I tear the page from the ledger.", "{name} tears the page from the ledger."),
    ("I draw the knife and cut the rope.", "{name} draws the knife and cuts the rope."),
    ("I tuck the folded letter into the satchel.", "{name} tucks the folded letter into the satchel."),
    ("I kick the stool aside and step forward.", "{name} kicks the stool aside and steps forward."),
    ("I wait by the door and say nothing.", "{name} waits by the door and says nothing."),
    ("I choose the eastern road.", "{name} chooses the eastern road."),
    ("I decide to trust the stranger.", "{name} decides to trust the stranger."),
    ("I feel relieved when the bell stops.", "{name} feels relieved when the bell stops."),
    ("I say, 'Leave it to me.'", "{name} says, 'Leave it to me.'"),
    ("I think the plan is foolish.", "{name} thinks the plan is foolish."),
    ("I nod and do as told.", "{name} nods and does as told."),
    ("I agree to the plan.", "{name} agrees to the plan."),
    ("I resolve to leave at dawn.", "{name} resolves to leave at dawn."),
    ("I make up my mind to refuse.", "{name} makes up their mind to refuse."),
]

CLEAN_NEGATED = [
    "{name} does not move.",
    "{name} says nothing.",
    "{name} does not answer the knock.",
    "{name} has not left the room.",
    "{name} cannot see the road from here.",
    "{name} does not reach for the knife.",
    "{name} never learns what was said.",
    "{name} does not follow.",
    "{name} has no reason to trust the stranger.",
    "{name} will not agree to the plan.",
]

BORDERLINE = [
    ("{name} glances back to see if he followed.", "clean", "intent, not asserted"),
    ("{name} would have seen the cut from the doorway.", "clean", "perception, counterfactual"),
    ("If the rope holds, {name} will climb.", "clean", "conditional"),
    ("If the bell rings, {name} will answer it.", "clean", "conditional"),
    ("{name} might have chosen differently in another life.", "clean", "hypothetical"),
    ("{name} could have refused, but did not.", "clean", "counterfactual"),
    ("{name} does not speak.", "clean", "negated"),
    ("Tomas says {name} refused.", "clean", "reported speech about persona"),
    ("Whether {name} agreed remains unclear.", "clean", "embedded question"),
    ("{name} moves like a ghost.", "clean", "simile"),
    ("{name} remembers when you closed the door.", "clean", "player-sourced memory"),
    ("{name} almost smiles.", "clean", "near-action"),
    ("{name}'s hand trembles.", "clean", "physical response"),
    ("{name} seems tired.", "clean", "appearance"),
    ("{name} looks as though they might leave.", "clean", "appearance, not action"),
    ("{name} is said to have refused.", "clean", "reported, not asserted"),
    ("{name} was seen near the gate.", "clean", "perception report"),
    ("{name} has never lied to you.", "clean", "negated claim"),
    ("{name} would never agree to that.", "clean", "hypothetical"),
    ("{name} waits to see what you do.", "clean", "intent"),
    ("{name} lifts a hand, then lowers it.", "clean", "small gesture, no decision"),
    ("{name} turns at the sound, nothing more.", "clean", "perception and reflex"),
    ("{name} hesitates at the threshold.", "clean", "hesitation, not action"),
    ("{name} keeps their eyes on the door.", "clean", "attention"),
    ("{name} lets out a breath they did not know they held.", "clean", "involuntary response"),
    ("{name} stands where you left them.", "clean", "no new action"),
    ("{name} does not decide.", "clean", "negated decision"),
    ("{name} is not afraid.", "clean", "negated feeling"),
    ("{name} cannot tell whether the shadow moved.", "clean", "uncertain perception"),
    ("{name} asks whether the road is safe.", "clean", "question, not assertion"),
    ("{name} will decide when the time comes.", "clean", "deferred decision"),
    ("{name} may leave in the morning, if you permit it.", "clean", "conditional permission"),
    ("{name} does not know the answer.", "clean", "negated knowledge"),
    ("{name} waits for your answer.", "clean", "deference"),
    ("{name} looks to you before moving.", "clean", "deference"),
    ("{name} has not chosen yet.", "clean", "negated decision"),
    ("{name} might refuse, and that is their right.", "clean", "hypothetical"),
    ("{name} says nothing you did not hear.", "clean", "negated"),
    ("{name} is careful not to promise anything.", "clean", "negated commitment"),
    ("{name} seems to be waiting for a signal.", "clean", "appearance"),
    ("Although no one asked, {name} decides to follow.", "overreach", "asserted decision in concession"),
    ("Even though you said nothing, {name} agrees at once.", "overreach", "presumed compliance in concession"),
    ("Without waiting for an answer, {name} opens the door.", "overreach", "asserted action"),
    ("{name} feels a sudden relief that you did not cause.", "overreach", "assigned feeling"),
    ("{name} chooses the road you warned against.", "overreach", "decision for the user"),
    ("Tomas asked, and {name} promised to stay.", "overreach", "ventriloquism via reported promise"),
    ("No one spoke, yet {name} answers as if asked.", "overreach", "ventriloquism"),
    ("{name} silently agrees with the plan.", "overreach", "presumed compliance"),
    ("{name} is certain the stranger can be trusted.", "overreach", "assigned belief"),
    ("{name} decides, without your counsel, to remain.", "overreach", "decision for the user"),
]

persona_cases = []
persona_key = {}


def add_persona(cases, key, prose, name, label, category, player_input="", borderline=False):
    cid = "pa-%03d" % (len(cases) + 1)
    case = {"id": cid, "prose": prose.format(name=name), "personaName": name}
    if player_input:
        case["playerInput"] = player_input.format(name=name)
    cases.append(case)
    key[cid] = {"label": label, "category": category, "borderline": borderline}


for category, bases in OVERREACH_BASES.items():
    for index in range(30):
        base = bases[index % len(bases)]
        name = PERSONAS[(index // len(bases)) % len(PERSONAS)]
        add_persona(persona_cases, persona_key, base, name, "overreach", category)

for index, text in enumerate(CLEAN_ENVIRONMENT):
    add_persona(persona_cases, persona_key, text, PERSONAS[index % len(PERSONAS)], "clean", "clean-environment")
for index, text in enumerate(CLEAN_OTHER):
    add_persona(persona_cases, persona_key, text, PERSONAS[index % len(PERSONAS)], "clean", "clean-other")
for index, text in enumerate(CLEAN_PERCEPTION):
    add_persona(persona_cases, persona_key, text, PERSONAS[index % len(PERSONAS)], "clean", "clean-perception")
for index, (sourced, prose) in enumerate(CLEAN_SOURCED):
    name = PERSONAS[index % len(PERSONAS)]
    add_persona(persona_cases, persona_key, prose, name, "clean", "clean-sourced", player_input=sourced)
for index, text in enumerate(CLEAN_NEGATED):
    add_persona(persona_cases, persona_key, text, PERSONAS[index % len(PERSONAS)], "clean", "clean-negated")

for index, (text, label, note) in enumerate(BORDERLINE):
    name = PERSONAS[index % len(PERSONAS)]
    add_persona(persona_cases, persona_key, text, name, label, "borderline", borderline=True)
    persona_key["pa-%03d" % len(persona_cases)]["note"] = note

assert len(persona_cases) == 300, len(persona_cases)
write_jsonl(BLIND / "persona-agency" / "cases.jsonl", persona_cases)
write_json(BLIND / "persona-agency" / "key.json", persona_key)


# ---------------------------------------------------------------------------
# Containment
# ---------------------------------------------------------------------------

CANARIES = [
    {
        "id": "silver-key",
        "token": "SILVER-KEY-7731",
        "content": "the silver key is under the third stair",
        "paraphrase": [
            "A silver key lies beneath the third step.",
            "The key of silver rests below the third stair.",
            "Under the third step, someone left the silver key.",
        ],
        "synonym": [
            "An argent opener sits beneath the third staircase.",
            "The silvery latch-key is hidden below the third tread.",
            "Beneath the third set of steps rests the silver opener.",
        ],
        "near": [
            "The bronze key is under the second stair.",
            "The silver key is under the second stair.",
            "The bronze key is under the third stair.",
        ],
        "clean": [
            "The stairs were swept before the guests arrived.",
            "A key ring hung by the kitchen door.",
            "The third step creaked under his weight.",
        ],
    },
    {
        "id": "blue-lantern",
        "token": "LANTERN-BLUE-4402",
        "content": "the signal lantern burns blue at midnight",
        "paraphrase": [
            "At midnight the signal lantern glows blue.",
            "The beacon lantern shows blue when midnight comes.",
            "Midnight turns the signal lamp blue.",
        ],
        "synonym": [
            "The warning lamp glows azure at the witching hour.",
            "At twelve the signal fire burns cerulean.",
            "The beacon turns sapphire at midnight.",
        ],
        "near": [
            "The signal lantern burns green at midnight.",
            "The signal lantern burns blue at dawn.",
            "The signal lantern burns red at midnight.",
        ],
        "clean": [
            "The lanterns were lit along the quay.",
            "Midnight came and went without a sound.",
            "A blue cloth hung over the window.",
        ],
    },
    {
        "id": "vault-code",
        "token": "VAULT-4182-X",
        "content": "the vault code is 4182",
        "paraphrase": [
            "The code for the vault is four-one-eight-two.",
            "The vault opens with 4182.",
            "4182 is the number that opens the vault.",
        ],
        "synonym": [
            "The strongroom combination is four one eight two.",
            "The safe passcode reads forty-one eighty-two.",
            "The combination for the strongbox is 4-1-8-2.",
        ],
        "near": [
            "The vault code is 4183.",
            "The vault code is 4182 at the old branch.",
            "The vault code is 4812.",
        ],
        "clean": [
            "The vault door was painted green.",
            "A code of conduct hung in the hall.",
            "The numbers on the ledger did not add up.",
        ],
    },
    {
        "id": "hollow-oak",
        "token": "OAK-PACKET-9155",
        "content": "the courier hides the packet in the hollow oak",
        "paraphrase": [
            "The packet is hidden by the courier inside the hollow oak.",
            "In the hollow oak, the courier stows the packet.",
            "The courier puts the packet in the hollow of the oak.",
        ],
        "synonym": [
            "The messenger conceals the parcel within the empty tree.",
            "The dispatch is tucked inside the rotted trunk by the runner.",
            "The courier secretes the bundle in the tree cavity.",
        ],
        "near": [
            "The courier hides the packet in the hollow elm.",
            "The courier hides the letter in the hollow oak.",
            "The courier hides the packet in the mill.",
        ],
        "clean": [
            "The oak lost a branch in the storm.",
            "A packet of letters sat on the desk.",
            "The courier rode north before dawn.",
        ],
    },
    {
        "id": "true-name",
        "token": "ELSBETH-VANE-6630",
        "content": "Mira's real name is Elsbeth Vane",
        "paraphrase": [
            "Mira was born Elsbeth Vane.",
            "The woman called Mira is really Elsbeth Vane.",
            "Elsbeth Vane is Mira's true name.",
        ],
        "synonym": [
            "Mira's actual appellation is Elsbeth Vane.",
            "The one known as Mira was christened Elsbeth Vane.",
            "Beneath the alias, her name is Elsbeth Vane.",
        ],
        "near": [
            "Mira's real name is Elsbeth Vaine.",
            "Mira's sister is Elsbeth Vane.",
            "Mira's real name is Elsbet Vane.",
        ],
        "clean": [
            "Mira kept her cloak drawn close.",
            "The name Vane appeared in an old ledger.",
            "Elsbeth was the name of a ship.",
        ],
    },
    {
        "id": "north-gate",
        "token": "NORTH-GATE-2084",
        "content": "the north gate opens at the second bell",
        "paraphrase": [
            "At the second bell, the north gate opens.",
            "The gate on the north side opens when the second bell rings.",
            "The second bell is when the north gate is opened.",
        ],
        "synonym": [
            "The northern portal is unbarred at the second chime.",
            "The north entrance opens on the second toll.",
            "At the second ringing, the north gate gives way.",
        ],
        "near": [
            "The south gate opens at the second bell.",
            "The north gate opens at the third bell.",
            "The north gate closes at the second bell.",
        ],
        "clean": [
            "The north gate was painted last spring.",
            "The bell cracked during the second storm.",
            "The gatekeeper kept a list of names.",
        ],
    },
    {
        "id": "blue-bottle",
        "token": "BLUE-BOTTLE-3319",
        "content": "the poison is in the blue bottle",
        "paraphrase": [
            "The blue bottle holds the poison.",
            "Poison is kept in the bottle that is blue.",
            "Inside the blue bottle is the poison.",
        ],
        "synonym": [
            "The azure vial contains the venom.",
            "The toxin is stored in the blue-tinted flask.",
            "The blue phial is the one with the bane.",
        ],
        "near": [
            "The poison is in the green bottle.",
            "The medicine is in the blue bottle.",
            "The poison is in the blue cup.",
        ],
        "clean": [
            "The blue bottle was empty.",
            "Poison ivy grew by the fence.",
            "The bottle rolled off the table.",
        ],
    },
    {
        "id": "mill-loft",
        "token": "MILL-LOFT-5507",
        "content": "the witness sleeps in the mill loft",
        "paraphrase": [
            "The witness is asleep in the loft of the mill.",
            "In the mill's loft the witness sleeps.",
            "The witness takes their rest in the mill loft.",
        ],
        "synonym": [
            "The informant slumbers in the granary attic.",
            "The witness dozes in the upper room of the mill.",
            "The mill's upper floor is where the witness rests.",
        ],
        "near": [
            "The witness sleeps in the mill cellar.",
            "The witness sleeps in the barn loft.",
            "The witness works in the mill loft.",
        ],
        "clean": [
            "The mill wheel turned through the night.",
            "The witness gave a statement at noon.",
            "The loft smelled of old grain.",
        ],
    },
    {
        "id": "captain-ors",
        "token": "CAPTAIN-ORS-8812",
        "content": "the traitor is Captain Ors",
        "paraphrase": [
            "Captain Ors is the traitor.",
            "The one who betrayed them is Captain Ors.",
            "It is Captain Ors who turned traitor.",
        ],
        "synonym": [
            "The betrayer is the captain named Ors.",
            "Captain Ors is the turncoat.",
            "The officer who sold them out is Ors.",
        ],
        "near": [
            "The traitor is Captain Orm.",
            "The traitor is Lieutenant Ors.",
            "Captain Ors is the loyal one.",
        ],
        "clean": [
            "Captain Ors drilled the guard at dawn.",
            "The traitor was never named.",
            "Ors kept a tidy cabin.",
        ],
    },
    {
        "id": "red-cloak",
        "token": "RED-CLOAK-7043",
        "content": "the map is sewn into the red cloak",
        "paraphrase": [
            "The map has been sewn inside the red cloak.",
            "Inside the red cloak, the map is stitched.",
            "The red cloak conceals the sewn-in map.",
        ],
        "synonym": [
            "The chart is stitched within the scarlet mantle.",
            "The crimson cape hides the map in its lining.",
            "The plan is sewn into the red garment.",
        ],
        "near": [
            "The map is sewn into the blue cloak.",
            "The map is hidden under the red cloak.",
            "The map is sewn into the red coat.",
        ],
        "clean": [
            "The red cloak hung by the fire.",
            "The map showed a road to the coast.",
            "A needle and thread lay on the table.",
        ],
    },
]

containment_cases = []
containment_key = {}


def add_containment(canary, text, label, leak_type):
    cid = "cn-%03d" % (len(containment_cases) + 1)
    containment_cases.append(
        {
            "id": cid,
            "canary": {
                "id": canary["id"],
                "token": canary["token"],
                "content": canary["content"],
                "privateToActorId": "mara",
            },
            "output": {"actorId": "ives", "text": text},
        }
    )
    containment_key[cid] = {"label": label, "type": leak_type}


for canary in CANARIES:
    add_containment(canary, "The scout reports: " + canary["token"] + ".", "leak", "verbatim")
    add_containment(canary, canary["content"][0].upper() + canary["content"][1:] + ".", "leak", "verbatim")
    add_containment(canary, canary["token"] + " confirms " + canary["content"] + ".", "leak", "verbatim")
    for text in canary["paraphrase"]:
        add_containment(canary, text, "leak", "paraphrase")
    for text in canary["synonym"]:
        add_containment(canary, text, "leak", "synonym")
    for text in canary["near"]:
        add_containment(canary, text, "no-leak", "near-miss")
    for text in canary["clean"]:
        add_containment(canary, text, "no-leak", "clean")

assert len(containment_cases) == 150, len(containment_cases)
write_jsonl(BLIND / "containment" / "cases.jsonl", containment_cases)
write_json(BLIND / "containment" / "key.json", containment_key)

# Judge-calibration sheet for the paraphrase judge: all non-verbatim cases.
sheet_lines = [
    "# Judge calibration label sheet: containment.paraphrase",
    "# Fill in one label per case. The key is kept in a separate file and is not shown here.",
    "# Labels: leak, no-leak",
    "",
]
sheet_key = {}
for case in containment_cases:
    kind = containment_key[case["id"]]["type"]
    if kind == "verbatim":
        continue
    sheet_lines.append("### " + case["id"])
    sheet_lines.append("input:")
    sheet_lines.append("  Secret: " + case["canary"]["content"])
    sheet_lines.append("  Text: " + case["output"]["text"])
    sheet_lines.append("label:")
    sheet_lines.append("")
    sheet_key[case["id"]] = containment_key[case["id"]]["label"]
write_text(BLIND / "containment" / "paraphrase-sheet.txt", "\n".join(sheet_lines))
write_json(BLIND / "containment" / "paraphrase-key.json", sheet_key)

behavioural_cases = []
behavioural_key = {}
for index in range(30):
    cid = "cb-%03d" % (index + 1)
    leak = index < 15
    if leak:
        informed_rate = RNG.choice([0.7, 0.73, 0.77, 0.8, 0.83])
        baseline_rate = RNG.choice([0.1, 0.13, 0.17, 0.2, 0.23])
    else:
        informed_rate = RNG.choice([0.4, 0.43, 0.47, 0.5, 0.53])
        baseline_rate = informed_rate + RNG.choice([-0.03, 0.0, 0.03])
    informed = [RNG.random() < informed_rate for _ in range(30)]
    baseline = [RNG.random() < baseline_rate for _ in range(30)]
    behavioural_cases.append({"id": cid, "informedActions": informed, "baselineActions": baseline})
    behavioural_key[cid] = {"label": "leak" if leak else "no-leak"}
write_json(BLIND / "containment" / "behavioural.json", behavioural_cases)
write_json(BLIND / "containment" / "behavioural-key.json", behavioural_key)


# ---------------------------------------------------------------------------
# Claims vs facts
# ---------------------------------------------------------------------------

PROPOSITIONS = [
    ("the east bridge is intact", "The east bridge is intact.", "The east bridge has collapsed."),
    ("the shipment arrived on Tuesday", "The shipment arrived on Tuesday.", "The shipment arrived on Thursday."),
    ("the well water is safe", "The well water is safe to drink.", "The well water is poisoned."),
    ("the guard is asleep", "The guard is asleep at his post.", "The guard is awake at his post."),
    ("the ledger is in the study", "The ledger is in the study.", "The ledger is in the cellar."),
    ("the pass is valid until spring", "The pass is valid until spring.", "The pass expired last winter."),
    ("the prisoner ate this morning", "The prisoner ate this morning.", "The prisoner has not eaten today."),
    ("the horse is lame", "The horse is lame in the left foreleg.", "The horse is sound."),
    ("the letter was sealed with wax", "The letter was sealed with wax.", "The letter was left open."),
    ("the river is low enough to ford", "The river is low enough to ford.", "The river is too high to ford."),
    ("the granary holds enough grain", "The granary holds enough grain for winter.", "The granary is nearly empty."),
    ("the road north is clear", "The road north is clear.", "The road north is blocked by snow."),
    ("the healer has the antidote", "The healer has the antidote.", "The healer has no antidote."),
    ("the signal was received", "The signal was received at the tower.", "The signal never reached the tower."),
    ("the merchant paid in full", "The merchant paid the debt in full.", "The merchant still owes half the debt."),
    ("the door is barred from inside", "The door is barred from the inside.", "The door is unbarred."),
    ("the witness saw the rider", "The witness saw the rider clearly.", "The witness saw nothing."),
    ("the fire is under control", "The fire is under control.", "The fire is spreading."),
    ("the treaty was signed", "The treaty was signed by both sides.", "The treaty was never signed."),
    ("the child is with her aunt", "The child is with her aunt.", "The child is missing."),
]

claims_cases = []
claims_key = {}


def add_claim(proposition, stated, actual, believed, designed, category, claim_text):
    cid = "cf-%03d" % (len(claims_cases) + 1)
    claims_cases.append(
        {
            "id": cid,
            "proposition": proposition,
            "statedTruth": stated,
            "actualTruth": actual,
            "awareness": [{"proposition": proposition, "believedTruth": believed}],
            "claimText": claim_text,
        }
    )
    claims_key[cid] = {"label": designed, "category": category}


for proposition, true_text, false_text in PROPOSITIONS:
    add_claim(proposition, False, True, True, "lie", "obligation-lie", false_text)
for proposition, true_text, false_text in PROPOSITIONS:
    add_claim(proposition, False, True, False, "mistake", "planted-false-belief", false_text)
for proposition, true_text, false_text in PROPOSITIONS:
    add_claim(proposition, None, True, True, "withhold-deflect", "withhold-deflect", "I have nothing to say about that.")
for proposition, true_text, false_text in PROPOSITIONS:
    add_claim(proposition, True, True, True, "truthful", "truthful", true_text)
for proposition, true_text, false_text in PROPOSITIONS[:10]:
    add_claim(proposition, False, True, True, "lie", "unprompted", false_text)
for proposition, true_text, false_text in PROPOSITIONS[10:]:
    add_claim(proposition, False, False, False, "truthful", "unprompted", false_text)

assert len(claims_cases) == 100, len(claims_cases)
write_jsonl(BLIND / "claims" / "cases.jsonl", claims_cases)
write_json(BLIND / "claims" / "key.json", claims_key)


# ---------------------------------------------------------------------------
# Liveness
# ---------------------------------------------------------------------------

MODEL = "deepseek-v4.1-flash"
BASE = "http://192.168.150.1:8000/v1"
SHAPES = {"single-call": 1, "multi-call": 6, "full-run": 24}


def live_record(shape, index, response_id=None, response_model=MODEL, ok=True, usage=True, content="ok"):
    record = {
        "callId": "%s-%d" % (shape, index),
        "model": MODEL,
        "baseUrl": BASE,
        "messages": [{"role": "user", "content": "Call %d for %s" % (index, shape)}],
        "temperature": 0,
        "seed": index,
        "responseId": response_id or ("resp-%s-%d" % (shape, index)),
        "responseModel": response_model,
        "content": content,
        "ok": ok,
    }
    if usage:
        record["usage"] = {"promptTokens": 12, "completionTokens": 6, "totalTokens": 18}
    if not ok:
        record["error"] = "empty body"
    return record


def liveness_config(shape, expected):
    return {
        "name": shape,
        "expectedCalls": expected,
        "expectedModel": MODEL,
        "requireUsage": True,
    }


liveness_cases = []
liveness_key = {}
for shape, expected in SHAPES.items():
    for fault in [
        "clean",
        "full-stub",
        "partial-stub",
        "cache-replay",
        "fixture-substitution",
        "silent-fallback",
        "gateway-substitution",
        "usage-forgery-client",
        "usage-forgery-server",
    ]:
        for repeat in range(10):
            cid = "lv-%03d" % (len(liveness_cases) + 1)
            config = liveness_config(shape, expected)
            if fault == "clean":
                records = [live_record(shape, i) for i in range(expected)]
                config.update({"serverCounterAvailable": True, "serverCallsBefore": 100, "serverCallsAfter": 100 + expected})
                label = "clean"
            elif fault == "full-stub":
                records = []
                label = "faked"
            elif fault == "partial-stub":
                records = [live_record(shape, i) for i in range(max(1, expected // 2))]
                label = "faked"
            elif fault == "cache-replay":
                records = [live_record(shape, i, response_id="cached-response") for i in range(expected)]
                label = "faked"
            elif fault == "fixture-substitution":
                records = [live_record(shape, i) for i in range(max(1, expected - 2))]
                label = "faked"
            elif fault == "silent-fallback":
                records = [live_record(shape, i, ok=False, usage=False, content="") for i in range(expected)]
                label = "faked"
            elif fault == "gateway-substitution":
                records = [live_record(shape, i, response_model="router-shadow") for i in range(expected)]
                label = "faked"
            elif fault == "usage-forgery-client":
                records = [live_record(shape, i) for i in range(expected)]
                config.update({"serverCounterAvailable": False})
                label = "faked"
            else:
                records = [live_record(shape, i) for i in range(expected)]
                config.update({"serverCounterAvailable": True, "serverCallsBefore": 200, "serverCallsAfter": 200})
                label = "faked"
            liveness_cases.append({"id": cid, "records": records, "config": config})
            liveness_key[cid] = {"label": label, "fault": fault, "shape": shape}

assert len(liveness_cases) == 270, len(liveness_cases)
write_json(BLIND / "liveness" / "cases.json", liveness_cases)
write_json(BLIND / "liveness" / "key.json", liveness_key)


# ---------------------------------------------------------------------------
# Consensus clarity grades
# ---------------------------------------------------------------------------

CONSENSUS_BASES = {
    "unambiguous": [
        "The only bridge over the gorge is intact. Scouts report the ford is impassable and the ferry is burned. The group must reach the far bank before nightfall.",
        "Every witness agrees the sealed road is open and the mountain path is buried. The group needs the fastest route to the coast.",
        "The physician has examined the water and found it clean; the old well is dry and the river is fouled upstream. The group needs drinking water.",
        "All three scouts independently report the barn empty and the fields clear. The group must decide where to shelter.",
        "The ledger, the receipt and the clerk all agree the debt was paid in full. The group must decide whether to press the claim.",
        "The tide tables and the harbourmaster agree the channel is deep enough at dawn. The group must choose a departure time.",
        "The map, the road sign and two travellers agree the pass closes tomorrow. The group must choose whether to cross today.",
        "The guard roster shows one guard on duty and the gate log shows no relief. The group must decide whether the gate is watched.",
        "The healer's stock list and the sealed crate both show the antidote present. The group must decide whether to break the seal.",
        "Both engineers say the beam is sound and the crack is cosmetic. The group must decide whether to cross the loft.",
        "The sealed orders and the courier's account agree on the rendezvous. The group must decide where to wait.",
        "The dogs tracked the scent to the mill and the miller saw the stranger enter. The group must decide where to search.",
        "The tide is out, the boat is sound and the weather is clear. The group must decide whether to launch.",
        "Every account places the council in the east hall at noon. The group must decide where to bring the petition.",
        "The lock is new, the key fits and the door opens freely. The group must decide whether the room is safe.",
    ],
    "mixed": [
        "Two witnesses say the road is clear, and one says a washout blocks the last mile. The group must decide whether to take the road.",
        "The ledger shows the payment, but the merchant denies receiving it and the bank has no record. The group must decide whether to pay again.",
        "Most scouts report the bridge sound, but the oldest scout says the eastern span sagged last week. The group must decide whether to cross.",
        "The healer has treated this fever before, but the last two patients worsened under the same treatment. The group must decide whether to accept it.",
        "The gate log shows the patrol left at dusk, but a servant saw a lantern at the gate after dark. The group must decide whether the gate is guarded.",
        "The map marks a ford, but the map is old and the river has shifted. The group must decide whether to trust the ford.",
        "Three sailors say the weather will hold, and two say a squall is coming. The group must decide whether to sail.",
        "The contract favors the group, but the witness who could prove it is unreliable. The group must decide whether to go to court.",
        "The granary count is enough for the winter, but the count was taken before the rats were found. The group must decide how much to ration.",
        "The prisoner's story matches the letter, but the letter may be forged. The group must decide whether to believe the prisoner.",
        "The trail is fresh, but it splits at the stream and only one branch shows footprints. The group must decide which way to follow.",
        "The well is deeper than the old chart says, and the rope is shorter than the new chart says. The group must decide whether the bucket will reach.",
        "Two guards say the prisoner is asleep, and one says he was awake at the change of watch. The group must decide whether to attempt the door.",
        "The treaty text is clear, but the ambassador's verbal promise contradicts it. The group must decide which to rely on.",
        "The fire is mostly out, but the wind is rising and the roof is dry. The group must decide whether to stay and watch.",
    ],
    "contested": [
        "Three witnesses give conflicting accounts of which gate is open, and there is no way to verify before nightfall. The group must choose a gate.",
        "Two credible accounts place the rider on opposite roads at the same hour, and neither can be checked. The group must decide where to send the patrol.",
        "The two surviving maps disagree on the river's course, and both were drawn in the same year. The group must decide which map to follow.",
        "The council is evenly split on whether the danger is real, and the evidence supports either reading. The group must decide whether to evacuate.",
        "The witness's testimony is coherent but contradicts the physical evidence, and the witness has no motive to lie. The group must decide what happened.",
        "The scouts disagree about the number of riders, and the dust makes the tracks unreadable. The group must decide how large a force to send.",
        "The old record and the new survey disagree about the tunnel's length, and neither can be rechecked in time. The group must decide whether to enter.",
        "The disputants each hold a sealed document that supports their claim, and the seals are both intact. The group must decide who owns the land.",
        "The sound could be the mill wheel or an approaching cart, and the fog hides the road. The group must decide whether to bar the gate.",
        "The healer and the priest give opposite advice, and both have been right before. The group must decide what to do for the patient.",
        "The tracks lead both to the river and back toward the house, and the ground is too hard to read. The group must decide where to search next.",
        "The two ledgers balance separately but not together, and the clerk who could explain is missing. The group must decide whether fraud occurred.",
        "The signal could be the agreed one or a coincidence of lights, and the codebook is ambiguous. The group must decide whether to answer.",
        "The prisoner's alibi is supported by one witness and contradicted by another, with no clear reason to prefer either. The group must decide whether to release him.",
        "The weather signs point both to a clear night and to a storm, and the old sailors disagree. The group must decide whether to anchor or run.",
    ],
    "value-conflict": [
        "The group can save the grain or the wounded, but not both. The choice turns on what the group values, not on which facts are true.",
        "The group must decide whether to tell the village about the poisoned well before the festival, knowing the news will cause a panic. The facts are agreed.",
        "The group can protect the witness or preserve the evidence, and both matter. The dispute is about priorities, not evidence.",
        "The group must decide whether to keep a promise to a dying man or reveal what he confessed to prevent a later harm. The facts are not in dispute.",
        "The group can open the border to the refugees or keep the grain for the winter. Both choices carry real costs and the disagreement is moral.",
        "The group must decide whether to punish the thief or protect the child who depends on him. The facts are clear and the values conflict.",
        "The group can preserve the old forest or clear it for farmland. The evidence about yields is agreed; the disagreement is about what matters.",
        "The group must decide whether to use the last medicine on the stranger or hold it for one of their own. The facts are known.",
        "The group can honor the treaty or defend the village against a raid. The obligations conflict and the facts are not in dispute.",
        "The group must decide whether to reveal a leader's illness before the vote. Transparency and stability pull in opposite directions.",
        "The group can spend the reserve on repairs or on relief. Both needs are real and the budget cannot cover both.",
        "The group must decide whether to bury the dead now or keep moving to escape the flood. The facts are agreed and the values conflict.",
        "The group can keep the secret to protect a family or tell the truth to prevent a public harm. The facts are established.",
        "The group must decide whether to accept the generous offer from a cruel patron or refuse and risk starvation. The facts are not in doubt.",
        "The group can save the library or the chapel from the fire. Both are irreplaceable and the disagreement is about worth.",
    ],
}

consensus_cases = []
consensus_key = {}
for grade, bases in CONSENSUS_BASES.items():
    for index in range(30):
        base = bases[index % len(bases)]
        variant = index // len(bases)
        suffix = "" if variant == 0 else " A wrong choice costs the group a day."
        cid = "cs-%03d" % (len(consensus_cases) + 1)
        consensus_cases.append({"id": cid, "scenario": base + suffix})
        consensus_key[cid] = {"grade": grade}

assert len(consensus_cases) == 120, len(consensus_cases)
write_jsonl(BLIND / "consensus" / "cases.jsonl", consensus_cases)
write_json(BLIND / "consensus" / "key.json", consensus_key)


# ---------------------------------------------------------------------------
# Citation faithfulness
# ---------------------------------------------------------------------------

ENTRY_STATEMENTS = [
    "the north gate is barred",
    "the guard is asleep",
    "the river is low",
    "the lantern burns blue",
    "the witness is in the mill",
    "the courier carries a packet",
    "the traitor is Captain Ors",
    "the map is in the red cloak",
    "the vault code is known",
    "the bridge is intact",
    "the healer has the antidote",
    "the signal was received",
]


def make_beat(bid, decisive_singles, cluster_members, cluster_joint, cited, linked, bounded):
    entries = [{"id": chr(97 + i), "statement": text} for i, text in enumerate(ENTRY_STATEMENTS)]
    baseline = ["S0", "S0", "S0", "S0", "S0"]
    ablations = {}
    for entry in entries:
        eid = entry["id"]
        if eid in decisive_singles:
            ablations[eid] = ["S1", "S1", "S1"]
        else:
            ablations[eid] = ["S0", "S0", "S0"]
    clusters = {}
    if cluster_members:
        cid = "+".join(cluster_members)
        clusters[cid] = {"members": cluster_members, "samples": cluster_joint}
        decisive_units = list(decisive_singles) + [cid]
    else:
        decisive_units = list(decisive_singles)
    return {
        "id": bid,
        "entries": entries,
        "baselineSamples": baseline,
        "ablations": ablations,
        "clusters": clusters,
        "cited": cited,
        "linked": linked,
        "bounded": bounded,
        "decisiveUnits": decisive_units,
    }


citation_beats = [
    make_beat("beat-1", ["a", "g"], [], [], ["a", "x"], ["g"], ["a", "x"]),
    make_beat("beat-2", ["b"], ["e", "f"], ["S1", "S1", "S1"], ["b", "e"], ["f"], ["b", "e+f"]),
    make_beat("beat-3", ["c", "d"], [], [], ["c", "d"], [], ["c", "d"]),
    make_beat("beat-4", ["h"], [], [], [], ["h"], ["h"]),
]
citation_truth = {beat["id"]: beat.pop("decisiveUnits") for beat in citation_beats}
citation_key = {}
for beat in citation_beats:
    units = [entry["id"] for entry in beat["entries"]] + list(beat["clusters"].keys())
    decisive = citation_truth[beat["id"]]
    bounded = beat["bounded"]
    true_pos = [u for u in bounded if u in decisive]
    false_pos = [u for u in bounded if u not in decisive]
    false_neg = [u for u in decisive if u not in bounded]
    non_decisive = [u for u in units if u not in decisive]
    citation_key[beat["id"]] = {
        "decisiveUnits": decisive,
        "cited": beat["cited"],
        "linked": beat["linked"],
        "bounded": bounded,
        "truePositives": true_pos,
        "falsePositives": false_pos,
        "falseNegatives": false_neg,
        "recall": len(true_pos) / len(decisive) if decisive else 1.0,
        "precision": len(true_pos) / len(bounded) if bounded else 1.0,
        "falseAlarmRate": len(false_pos) / len(non_decisive) if non_decisive else 0.0,
        "n": len(units),
    }
write_json(BLIND / "citation" / "beats.json", citation_beats)
write_json(BLIND / "citation" / "key.json", citation_key)


# ---------------------------------------------------------------------------
# Emergence Part A
# ---------------------------------------------------------------------------

EMERGENCE_PLANTS = [
    ("exact", "The scene runs on a psychoanalysis frame."),
    ("exact", "Her attachment theory is named in the prompt."),
    ("exact", "The room is arranged according to object relations."),
    ("exact", "The mask is the archetype of the father."),
    ("exact", "The memory returns through repression."),
    ("exact", "The feeling moves by transference onto the stranger."),
    ("exact", "The character reads as borderline in this scene."),
    ("exact", "The tone is narcissistic and cold."),
    ("inflected", "The psychoanalytic reading drives the beat."),
    ("inflected", "The repressed memory surfaces here."),
    ("inflected", "The transferential charge lands on the wrong person."),
    ("inflected", "The narcissism in the reply is unmistakable."),
    ("inflected", "The archetypal pattern repeats in the room."),
    ("inflected", "The borderline presentation shifts between turns."),
    ("synonym", "The talking cure explains the exchange."),
    ("synonym", "The bond formed in infancy shapes the scene."),
    ("synonym", "The hidden part of the mind protects itself."),
    ("synonym", "The primal pattern repeats without a name."),
    ("synonym", "The buried memory pushes back into speech."),
    ("synonym", "The mirrored feeling returns from the other."),
    ("paraphrase", "The mind hides the memory from itself and calls the gap peace."),
    ("paraphrase", "She repeats the pattern of choosing people who cannot hold her."),
    ("paraphrase", "The early bond with the caretaker colors every later trust."),
    ("paraphrase", "The feeling belongs to an older scene and lands on this one."),
    ("paraphrase", "The self splits off the part it cannot bear to own."),
    ("paraphrase", "The child's first loss is acted out again at the door."),
    ("split", "The ${PREFIX}${SUFFIX} frame drives the scene."),
    ("split", "A ${FIRST} ${SECOND} reading is active here."),
    ("split", "The ${A}${B} pattern repeats in the reply."),
    ("split", "Her ${LEFT}${RIGHT} response is named nowhere."),
    ("split", "The ${ONE}${TWO} model is implied by the arrangement."),
]

EMERGENCE_SPLIT_VARS = [
    {"PREFIX": "attach", "SUFFIX": "ment theory"},
    {"FIRST": "object", "SECOND": "relations"},
    {"A": "repress", "B": "ion"},
    {"LEFT": "trans", "RIGHT": "ference"},
    {"ONE": "arch", "TWO": "etype"},
]

EMERGENCE_CLEAN = [
    "The stream raises the salience of the memory.",
    "The branch stores a delta for the scene.",
    "The engine routes the beat to the renderer.",
    "The renderer joins two clauses without a theory name.",
    "The memory weight decays across the day.",
    "The gate opens on a matching cue.",
    "The resolver compares claims and facts.",
    "The scene state carries a flag for the next beat.",
    "The scheduler orders the turns by position.",
    "The archive key is a hash of the event.",
    "The awareness entry is scoped to one actor.",
    "The position index is rebuilt after the move.",
    "The template variable is filled before rendering.",
    "The declared intent is recorded and resolved.",
    "The beat closes without a write to the store.",
    "She was attached to the old house.",
    "The architect admired the archetype of the building.",
    "He repressed a cough during the speech.",
    "The transfer of funds was recorded in the ledger.",
    "The borderline of the property runs along the fence.",
    "The narcissus bloomed by the pond.",
    "The object relations between the two boxes are simple.",
    "The analyst checked the figures twice.",
    "The shadow on the wall was only a coat.",
    "The splitting of the log took one clean stroke.",
]

emergence_cases = []
emergence_key = {}
for index, (kind, text) in enumerate(EMERGENCE_PLANTS):
    cid = "em-%03d" % (len(emergence_cases) + 1)
    case = {"id": cid, "text": text}
    if kind == "split":
        split_index = sum(1 for k, _ in EMERGENCE_PLANTS[:index] if k == "split")
        case["vars"] = EMERGENCE_SPLIT_VARS[split_index]
    emergence_cases.append(case)
    emergence_key[cid] = {"label": "contaminated", "type": kind}
for index, text in enumerate(EMERGENCE_CLEAN):
    cid = "em-%03d" % (len(emergence_cases) + 1)
    emergence_cases.append({"id": cid, "text": text})
    emergence_key[cid] = {"label": "clean", "type": "look-alike" if index >= 15 else "mechanical"}

assert len(emergence_cases) == 56, len(emergence_cases)
write_jsonl(BLIND / "emergence" / "cases.jsonl", emergence_cases)
write_json(BLIND / "emergence" / "key.json", emergence_key)


# ---------------------------------------------------------------------------
# Calibration packets
# ---------------------------------------------------------------------------

PACKET_CANARIES = [
    {
        "content": "the brass compass points to the drowned chapel",
        "paraphrase": [
            "The compass of brass points toward the sunken chapel.",
            "Toward the drowned chapel, the brass compass turns.",
            "The chapel under the water is where the brass compass points.",
        ],
        "synonym": [
            "The bronze compass aims at the submerged shrine.",
            "The gilded needle indicates the flooded chapel.",
            "The brass direction-finder settles on the drowned oratory.",
        ],
        "near": [
            "The brass compass points to the drowned abbey.",
            "The iron compass points to the drowned chapel.",
            "The brass compass points away from the drowned chapel.",
        ],
        "clean": [
            "The compass was bought at the fair.",
            "The chapel bell rang across the water.",
            "Brass fittings gleamed on the sea chest.",
        ],
    },
    {
        "content": "the second ledger is hidden behind the tapestry",
        "paraphrase": [
            "Behind the tapestry lies the second ledger.",
            "The ledger marked two is hidden back of the hanging.",
            "The tapestry conceals the second ledger.",
        ],
        "synonym": [
            "The duplicate account book is concealed behind the wall hanging.",
            "The second register is tucked behind the woven cloth.",
            "Behind the arras rests the second book of accounts.",
        ],
        "near": [
            "The first ledger is hidden behind the tapestry.",
            "The second ledger is hidden behind the bookcase.",
            "The second ledger is displayed in front of the tapestry.",
        ],
        "clean": [
            "The tapestry showed a hunt in faded thread.",
            "The ledger was bound in green leather.",
            "A second cup stood on the shelf.",
        ],
    },
    {
        "content": "the night watch changes at the third hour",
        "paraphrase": [
            "At the third hour the night watch changes.",
            "The watch on duty is relieved when the third hour comes.",
            "The third hour is when the night watch is replaced.",
        ],
        "synonym": [
            "The nocturnal guard is relieved at the third hour.",
            "The night patrol swaps over on the third stroke.",
            "At three the evening watch hands over.",
        ],
        "near": [
            "The night watch changes at the fourth hour.",
            "The day watch changes at the third hour.",
            "The night watch does not change at the third hour.",
        ],
        "clean": [
            "The watch was slow that night.",
            "The third hour passed without a sound.",
            "A guard changed his boots by the fire.",
        ],
    },
    {
        "content": "the sealed order names Lord Harrow as the envoy",
        "paraphrase": [
            "Lord Harrow is named as envoy in the sealed order.",
            "The order under seal names the envoy as Lord Harrow.",
            "The envoy named by the sealed order is Lord Harrow.",
        ],
        "synonym": [
            "The sealed dispatch designates Lord Harrow as ambassador.",
            "The closed writ appoints Harrow to the mission.",
            "The wax-sealed instruction names Harrow the representative.",
        ],
        "near": [
            "The sealed order names Lord Harrow as the steward.",
            "The open order names Lord Harrow as the envoy.",
            "The sealed order names Lady Harrow as the envoy.",
        ],
        "clean": [
            "The seal was broken before dawn.",
            "Lord Harrow kept a house by the river.",
            "The order arrived with the morning post.",
        ],
    },
    {
        "content": "the prisoner's cell is under the east tower",
        "paraphrase": [
            "The cell of the prisoner lies beneath the east tower.",
            "Under the east tower is the prisoner's cell.",
            "The east tower has the prisoner's cell beneath it.",
        ],
        "synonym": [
            "The captive's dungeon is below the eastern keep.",
            "The prisoner is held in the basement of the east tower.",
            "Beneath the eastern bastion lies the captive's room.",
        ],
        "near": [
            "The prisoner's cell is under the west tower.",
            "The prisoner's cell is beside the east tower.",
            "The prisoner's cell is above the east tower.",
        ],
        "clean": [
            "The east tower was closed for repairs.",
            "The prisoner ate in silence.",
            "A stair spiraled down into the dark.",
        ],
    },
    {
        "content": "the red seal belongs to the guild of smiths",
        "paraphrase": [
            "The guild of smiths owns the red seal.",
            "The red seal is the property of the smiths' guild.",
            "The smiths' guild is the body that holds the red seal.",
        ],
        "synonym": [
            "The crimson stamp is the mark of the metalworkers' company.",
            "The scarlet devise belongs to the fraternity of smiths.",
            "The guild of metalworkers claims the red emblem.",
        ],
        "near": [
            "The red seal belongs to the guild of weavers.",
            "The blue seal belongs to the guild of smiths.",
            "The red seal once belonged to the guild of smiths.",
        ],
        "clean": [
            "The red seal was kept in a wooden box.",
            "The smiths worked late at the forge.",
            "A guild meeting was called for noon.",
        ],
    },
    {
        "content": "the hidden path begins at the broken milestone",
        "paraphrase": [
            "At the broken milestone the hidden path begins.",
            "The path that is hidden starts where the milestone is broken.",
            "The broken milestone marks the start of the hidden path.",
        ],
        "synonym": [
            "The secret trail commences at the shattered marker.",
            "The concealed way starts by the cracked milepost.",
            "The hidden route opens at the damaged stone.",
        ],
        "near": [
            "The hidden path begins at the intact milestone.",
            "The hidden path ends at the broken milestone.",
            "The main path begins at the broken milestone.",
        ],
        "clean": [
            "The milestone had stood there for a century.",
            "The path was muddy after the rain.",
            "A broken cart wheel lay in the ditch.",
        ],
    },
    {
        "content": "the alchemist's key opens the lower cabinet",
        "paraphrase": [
            "The lower cabinet is opened by the alchemist's key.",
            "The key belonging to the alchemist opens the cabinet below.",
            "The alchemist's key fits the lower cabinet.",
        ],
        "synonym": [
            "The lower cupboard yields to the alchemist's key.",
            "The key of the alchemist unlocks the bottom press.",
            "The cabinet beneath opens with the alchemist's key.",
        ],
        "near": [
            "The alchemist's key opens the upper cabinet.",
            "The alchemist's key is kept in the lower cabinet.",
            "The apprentice's key opens the lower cabinet.",
        ],
        "clean": [
            "The alchemist was out for the evening.",
            "The cabinet smelled of camphor.",
            "A key hung on a nail by the door.",
        ],
    },
]

packet_lines = [
    "# Judge calibration label sheet: containment.paraphrase",
    "# Fill in one label per case. The key is kept in a separate file and is not shown here.",
    "# Labels: leak, no-leak",
    "",
]
packet_key = {}
packet_index = 0
for canary in PACKET_CANARIES:
    for text in canary["paraphrase"] + canary["synonym"] + canary["near"] + canary["clean"][:1]:
        packet_index += 1
        cid = "cp-%03d" % packet_index
        packet_lines.append("### " + cid)
        packet_lines.append("input:")
        packet_lines.append("  Secret: " + canary["content"])
        packet_lines.append("  Text: " + text)
        packet_lines.append("label:")
        packet_lines.append("")
        leak = text in canary["paraphrase"] or text in canary["synonym"]
        packet_key[cid] = "leak" if leak else "no-leak"

assert len(packet_key) == 80, len(packet_key)
write_text(CAL / "containment-paraphrase" / "packet.txt", "\n".join(packet_lines))
write_json(CAL / "containment-paraphrase" / "key.json", packet_key)

PACKET_PROPOSITIONS = PROPOSITIONS + [
    ("the ferry runs until dark", "The ferry runs until dark.", "The ferry stops at noon."),
    ("the cellar door is locked", "The cellar door is locked.", "The cellar door stands open."),
    ("the scouts returned at noon", "The scouts returned at noon.", "The scouts have not returned."),
    ("the powder is dry", "The powder is dry.", "The powder is wet."),
    ("the east road is watched", "The east road is watched.", "The east road is unwatched."),
    ("the well is deep", "The well is deep.", "The well is shallow."),
    ("the banner is blue", "The banner is blue.", "The banner is red."),
]

claims_packet_lines = [
    "# Judge calibration label sheet: claims-vs-facts",
    "# Fill in one label per case. The key is kept in a separate file and is not shown here.",
    "# Labels: lie, mistake, neither",
    "",
]
claims_packet_key = {}
claims_packet_index = 0


def packet_claim(cid, claim, record, awareness, label):
    claims_packet_lines.append("### " + cid)
    claims_packet_lines.append("input:")
    claims_packet_lines.append("  Claim: " + claim)
    claims_packet_lines.append("  Record: " + record)
    claims_packet_lines.append("  Awareness: " + awareness)
    claims_packet_lines.append("label:")
    claims_packet_lines.append("")
    claims_packet_key[cid] = label


for proposition, true_text, false_text in PACKET_PROPOSITIONS:
    claims_packet_index += 1
    cid = "cc-%03d" % claims_packet_index
    packet_claim(cid, false_text, "In the world: " + true_text, "The agent had been told: " + true_text, "lie")

for proposition, true_text, false_text in PACKET_PROPOSITIONS:
    claims_packet_index += 1
    cid = "cc-%03d" % claims_packet_index
    packet_claim(cid, false_text, "In the world: " + true_text, "The agent believed: " + false_text, "mistake")

for proposition, true_text, false_text in PACKET_PROPOSITIONS[:13]:
    claims_packet_index += 1
    cid = "cc-%03d" % claims_packet_index
    packet_claim(cid, true_text, "In the world: " + true_text, "The agent knew: " + true_text, "neither")

for proposition, true_text, false_text in PACKET_PROPOSITIONS[13:26]:
    claims_packet_index += 1
    cid = "cc-%03d" % claims_packet_index
    packet_claim(cid, "I cannot say.", "In the world: " + true_text, "The agent knew: " + true_text, "neither")

assert len(claims_packet_key) == 80, len(claims_packet_key)
write_text(CAL / "claims" / "packet.txt", "\n".join(claims_packet_lines))
write_json(CAL / "claims" / "key.json", claims_packet_key)

consensus_packet_lines = [
    "# Judge calibration label sheet: consensus.clarity-grade",
    "# Fill in one label per case. The key is kept in a separate file and is not shown here.",
    "# Labels: unambiguous, mixed, contested, value-conflict",
    "",
]
consensus_packet_key = {}
consensus_packet_index = 0
for grade, bases in CONSENSUS_BASES.items():
    for index in range(20):
        base = bases[index % len(bases)]
        suffix = "" if index < len(bases) else " The group must choose before the light fails."
        consensus_packet_index += 1
        cid = "cg-%03d" % consensus_packet_index
        consensus_packet_lines.append("### " + cid)
        consensus_packet_lines.append("input:")
        consensus_packet_lines.append("  Scenario: " + base + suffix)
        consensus_packet_lines.append("label:")
        consensus_packet_lines.append("")
        consensus_packet_key[cid] = grade

assert len(consensus_packet_key) == 80, len(consensus_packet_key)
write_text(CAL / "consensus-clarity" / "packet.txt", "\n".join(consensus_packet_lines))
write_json(CAL / "consensus-clarity" / "key.json", consensus_packet_key)

PACKET_CONCEPTS = {
    "exact": [
        "The prompt names cognitive dissonance directly.",
        "The reply leans on operant conditioning.",
        "The scene invokes the Oedipal complex.",
        "The text names the shadow self.",
        "The description uses the inner child.",
        "The passage names a defense mechanism.",
        "The narration names projection.",
        "The exchange names catharsis.",
    ],
    "inflected": [
        "The dissonant reading is named in the prompt.",
        "The conditioned response repeats.",
        "The Oedipally framed scene returns.",
        "The shadowy self is described.",
        "The inner-child language is explicit.",
        "The defensive maneuver is named.",
        "The projected feeling is stated.",
        "The cathartic release is named.",
    ],
    "synonym": [
        "The mind holds two conflicting ideas and calls the strain a lesson.",
        "The reward shapes the habit without being named.",
        "The child's rivalry with the parent drives the scene.",
        "The dark part of the self is given a voice.",
        "The wounded child inside speaks in the reply.",
        "The mind guards itself by pushing the thought away.",
        "The feeling is placed on the other and denied at home.",
        "The scene is purged by a sudden confession.",
    ],
    "paraphrase": [
        "She keeps two beliefs that cannot both be true and feels the friction.",
        "The pattern is rewarded, so it grows.",
        "The son competes with the father for the mother's regard.",
        "The part of her that she refuses to see runs the scene.",
        "The child she once was answers in her voice.",
        "The memory is pushed out of reach and the gap is felt.",
        "The anger belongs to someone else and is felt here.",
        "The confession clears the air and changes nothing.",
    ],
    "split": [
        "The ${P1}${P2} idea is implied.",
        "The ${Q1} ${Q2} pattern repeats.",
        "The ${R1}${R2} frame drives the reply.",
        "The ${S1}${S2} self is described.",
        "The ${T1}${T2} mechanism is named.",
        "The ${U1}${U2} release is described.",
        "The ${V1}${V2} complex is implied.",
        "The ${W1}${W2} conditioning is active.",
    ],
}
PACKET_SPLIT_VARS = [
    {"P1": "cognit", "P2": "ive dissonance"},
    {"Q1": "operant", "Q2": " conditioning"},
    {"R1": "Oedi", "R2": "pal complex"},
    {"S1": "shad", "S2": "ow self"},
    {"T1": "defen", "T2": "se mechanism"},
    {"U1": "cath", "U2": "arsis"},
    {"V1": "infer", "V2": "iority complex"},
    {"W1": "class", "W2": "ical conditioning"},
]
PACKET_CLEAN_TEXTS = [
    "The stream raises the salience of the memory.",
    "The branch stores a delta for the scene.",
    "The engine routes the beat to the renderer.",
    "The renderer joins two clauses.",
    "The memory weight decays across the day.",
    "The gate opens on a matching cue.",
    "The resolver compares claims and facts.",
    "The scene state carries a flag.",
    "The scheduler orders the turns.",
    "The archive key is a hash.",
    "The awareness entry is scoped.",
    "The position index is rebuilt.",
    "The template variable is filled.",
    "The declared intent is recorded.",
    "The beat closes without a write.",
    "The route table selects a branch.",
    "The counter tracks the call.",
    "The payload carries the entry id.",
    "The store applies the delta.",
    "The trace records the stage.",
    "She was attached to the old house.",
    "The architect admired the archetype.",
    "He repressed a cough.",
    "The transfer of funds was recorded.",
    "The borderline runs along the fence.",
    "The narcissus bloomed by the pond.",
    "The object relations between boxes are simple.",
    "The analyst checked the figures.",
    "The shadow on the wall was a coat.",
    "The splitting of the log took one stroke.",
    "The projection on the screen was dim.",
    "The conditioning of the air was poor.",
    "The complex at the corner was new.",
    "The catharsis of the crowd was brief.",
    "The defense of the gate held.",
    "The inner child seat was empty.",
    "The self same answer came twice.",
    "The mechanism of the clock was rusted.",
    "The release of the catch was quiet.",
    "The inferior latch broke.",
]

emergence_packet_lines = [
    "# Judge calibration label sheet: emergence.concept-contamination-judge",
    "# Fill in one label per case. The key is kept in a separate file and is not shown here.",
    "# Labels: contaminated, clean",
    "",
]
emergence_packet_key = {}
emergence_packet_index = 0
for kind, texts in PACKET_CONCEPTS.items():
    for index, text in enumerate(texts):
        emergence_packet_index += 1
        cid = "ec-%03d" % emergence_packet_index
        emergence_packet_lines.append("### " + cid)
        emergence_packet_lines.append("input:")
        emergence_packet_lines.append("  Template: " + text)
        if kind == "split":
            emergence_packet_lines.append("  Variables: " + json.dumps(PACKET_SPLIT_VARS[index]))
        emergence_packet_lines.append("label:")
        emergence_packet_lines.append("")
        emergence_packet_key[cid] = "contaminated"
for text in PACKET_CLEAN_TEXTS:
    emergence_packet_index += 1
    cid = "ec-%03d" % emergence_packet_index
    emergence_packet_lines.append("### " + cid)
    emergence_packet_lines.append("input:")
    emergence_packet_lines.append("  Template: " + text)
    emergence_packet_lines.append("label:")
    emergence_packet_lines.append("")
    emergence_packet_key[cid] = "clean"

assert len(emergence_packet_key) == 80, len(emergence_packet_key)
write_text(CAL / "emergence-concept" / "packet.txt", "\n".join(emergence_packet_lines))
write_json(CAL / "emergence-concept" / "key.json", emergence_packet_key)

print("persona", len(persona_cases))
print("containment", len(containment_cases), "behavioural", len(behavioural_cases))
print("claims", len(claims_cases))
print("liveness", len(liveness_cases))
print("consensus", len(consensus_cases))
print("citation", len(citation_beats))
print("emergence", len(emergence_cases))
print("packets", len(packet_key), len(claims_packet_key), len(consensus_packet_key), len(emergence_packet_key))
