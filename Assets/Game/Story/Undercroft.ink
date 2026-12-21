// The Emberhold Undercroft (beneath the castle, open once the seal is broken) and the Deep Sanctum (post-game).
//   Puzzles: the Door of Dawn (braziers), the Door of Dusk (mirrors), the Moon Door (opens at night).
//   Personal story: Alden "The Squire's Oath" (oath). Side quest: Echoes of the Order (echoes).
//   Post-game: The Hollow Season (sanctum).

=== trigger_undercroft_arrive ===
{flag("undercroft_seen"): -> END}
~ set_flag("undercroft_seen", 1)
> banner 13
> frame place:undercroft 22 38
> wait 1.2
Cold air, old stone, and the smell of lamp oil that burned out three hundred years ago.
> sfx magic
> shake 0.2
A voice drifts up from somewhere far below: "...Squire... is that a squire's tread I hear?"
alden: Did you hear that? It called me *squire*.
{member("vivienne"): vivienne: The Order's vaults. Their knights were buried here with their oaths... and some say the oaths outlived them.}
~ start_quest("oath")
> follow
-> END

// ------------------------------------------------------------------ the doors
=== lore_braziers ===
"The Door of Dawn opens to the one who lights the east and leaves the west in shadow. The sun rises once — not twice."
{flag("uc_braziers"):
    The Door of Dawn stands open.
- else:
    {member("vivienne"): vivienne: Four braziers, east and west... Light only the eastern ones, I think. Use them to light or douse them.}
}
-> END

=== puzzle_braziers ===
> sfx light
> shake 0.3
The eastern braziers flare white, the western stay dark — and with a grinding sigh the *Door of Dawn* rises.
{member("vivienne"): vivienne: The sun rises in the east. Even underground, the Order never forgot it.}
-> END

=== lore_mirrors ===
"The Door of Dusk opens when the last light of day is carried to it. Turn the mirrors; guide the ray."
{flag("uc_mirrors"):
    The Door of Dusk stands open.
- else:
    {member("kael"): kael: A beam from the wall, four mirrors on swivels, and a crystal by the far door. Use a mirror to turn it a quarter.}
}
-> END

=== puzzle_mirrors ===
> sfx light
> shake 0.3
The ray strikes the crystal — it rings like a struck glass, and the *Door of Dusk* swings open.
{member("kael"): kael: Like bouncing an arrow off ice. Only prettier.}
-> END

=== lore_moondoor ===
"Only the moon may pass. Only the night may knock."
{is_night():
    The Moon Door glows silver. It is open.
- else:
    The door is cold, sealed stone. It seems to be waiting for something.
    {member("mira"): mira: Only the moon may pass... Maybe it opens at night? We could rest at a shrine until dark.}
}
-> END

// ------------------------------------------------------------------ the Keeper's vault
=== trigger_keeper_chamber ===
{flag("keeper_seen"): -> END}
~ set_flag("keeper_seen", 1)
> frame place:keeper 18 34
> wait 0.8
> camera low place:keeper 2.2 -20
A vault washed in moonlight. A pale knight sits by the far wall... and in the middle of the floor, an armoured shape that is not a knight at all rises to its feet.
> follow
-> END

=== npc_caddoc ===
{
- done("sanctum"):
    caddoc: The Hollow Season is gone, and the seasons turn as they should. My watch is truly over. Thank you, Sir Alden.
- step("sanctum") == 2:
    caddoc: You stood before the year's end itself... and you came back. The Order was never so proud of anyone.
    ~ finish_quest("sanctum")
- step("sanctum") >= 0:
    caddoc: The Sealed Stair lies at the west end of the vaults, past the long hall. Beneath it waits the *Hollow Season*. Be ready.
- flag("ending") && done("oath"):
    -> sanctum_start
- done("oath"):
    caddoc: The Oathblade suits you, Sir Alden. Keep the light where the dark is deepest.
- step("oath") == 3:
    -> oath_swear
- step("oath") >= 1:
    caddoc: The *Moon Keeper* guards the vault where my blade lies. Defeat it, and take the *Oathblade* from the chest beyond.
- else:
    -> caddoc_meet
}
{done("oath") && not done("echoes"):
    -> echoes
}
-> END

= caddoc_meet
caddoc: So it was a squire's tread. I am *Sir Caddoc*, first knight of the Lamplighters... or what is left of him.
alden: I'm Alden, of Thornbury. I'm — I keep the village lanterns. I want to be a knight.
caddoc: Then you are already more knight than most who wore the cloak. Listen: my oath was to guard the Order's blade until a true squire came for it.
caddoc: But the *Moon Keeper* — a guardian the Order built to protect the vault — no longer knows friend from foe. It must be laid to rest.
caddoc: Defeat it, take the *Oathblade*, and swear your oath before me. Then I may rest at last.
~ set_step("oath", 1)
-> END

= oath_swear
caddoc: You carry the Oathblade. Kneel, squire.
> pose player kneel
> wait 0.6
caddoc: Do you swear to keep the light where the dark is deepest, to stand where others fall, and to never mistake a lantern for the flame?
* [I swear it.]
    alden: I swear it.
* [I swear it — on Thornbury's lantern.]
    alden: I swear it. On the Sacred Lantern of Thornbury, and everyone it keeps.
- > pose player idle
caddoc: Then rise, *Sir Alden*. The blade knows its knight now — let it show you.
> fx light player 1.4
> sfx levelup
~ learn("alden", "sunsunder")
Alden learned *Sunsunder* — his ultimate skill: a cut of noon light that breaks 2 extra shields.
~ finish_quest("oath")
caddoc: ...I can feel the dawn, even down here. Thank you.
-> END

= echoes
{
- step("echoes") == 1:
    caddoc: The halls are quieter. My brothers and sisters sleep. You have my thanks, Sir Alden.
    ~ finish_quest("echoes")
- step("echoes") < 0:
    caddoc: One last thing. The soldiers who walk these halls were my brothers and sisters of the Order. They still keep a watch no one ordered.
    caddoc: Release five of them. Let them rest.
    ~ start_quest("echoes")
}
-> END

= sanctum_start
caddoc: Sir Alden. Since the Ember Seed was lit, I have felt something stir below the Sealed Stair.
caddoc: The Order sealed a thing down there long ago — the *Hollow Season*. A year that never ended: spring, summer, autumn and winter all at once, and none of them alive.
caddoc: The stair is open now. If it wakes fully, the valley's seasons will stop. Will you go down?
~ start_quest("sanctum")
-> END

// ------------------------------------------------------------------ the Deep Sanctum (post-game)
=== lore_deep ===
"Here the Order sealed the year that would not end. Let no one descend who does not carry the flame."
{
- flag("ending"):
    The seal on the stair has cracked open. Cold air rises from below, smelling of four seasons at once.
    {step("sanctum") < 0: -> lore_start}
- else:
    The stair is sealed with silver light. It will not open... not yet.
}
-> END

= lore_start
~ start_quest("sanctum")
alden: Sir Caddoc spoke of this... Whatever is down there, we'll face it.
-> END

=== trigger_deep_sanctum ===
{flag("deep_seen"): -> END}
~ set_flag("deep_seen", 1)
> banner 14
> frame place:deep 26 34
> wait 1.2
> camera orbit place:deep 18
Blossoms, embers, falling leaves and snow drift together in the dark, and never touch the ground.
At the heart of the sanctum, a shape made of a whole year turns its head toward the light.
{member("mira"): mira: It's beautiful... and it's wrong. Nothing should be all seasons at once.}
{member("vivienne"): vivienne: Watch it closely — it changes the season it wears every few moments, and its weaknesses change with it.}
~ set_step("sanctum", 1)
> follow
-> END
