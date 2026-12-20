// Cloudvale — The Lantern at Season's End. Root of the story (ink, https://www.inklestudios.com/ink/).
//
// Compiled to Story.ink.json by `node Tools~/story.mjs` (also checked by `node Tools~/story.mjs --check`).
// The game (Scripts/StoryRunner.ts) runs one knot at a time:
//   intro, npc_<npcId> when the player talks to an NPC, trigger_<eventId> when an EventTrigger fires,
//   found(item) after a chest gives an item, ending after the last boss.
//
// Line kinds (see DESIGN.md, "Story data"):
//   speaker: text          a line of dialogue (speaker ids are listed in Cast.json)
//   text                   narration (no speaker)
//   > command args :: text a stage command for the game (camera, battle, fades...); text after :: is shown
//   * / + [choice]         choices, shown as a list
// Game state is read and changed only through the EXTERNAL functions below.

// ---- queries (no side effects)
EXTERNAL flag(name)            // number, 0 when unset; names declared in Quests.json "flags"
EXTERNAL count(item)           // items in the bag
EXTERNAL gold()
EXTERNAL member(hero)          // true when the hero is in the party
EXTERNAL step(quest)           // -1 = not started, else the current step index
EXTERNAL done(quest)
EXTERNAL progress(quest)       // count toward the current step's objective (items / defeats)
EXTERNAL hour()                // 0-23, the in-game clock (Data/Clock.json)
EXTERNAL is_night()            // true between Clock.json nightFrom and nightTo
EXTERNAL weather()             // the weather state id: "clear", "cloudy", "rain", "storm", "mist", "ashfall" (Data/Weather.json)
// ---- changes
EXTERNAL season()             // "spring", "summer", "autumn", "winter" (Data/Calendar.json)
EXTERNAL day()                // 1-based day of the season
EXTERNAL year()
EXTERNAL festival()           // true while the Lantern Festival runs
EXTERNAL caught(item)         // how many of a fish the party has caught
EXTERNAL fish_kinds()         // kinds of fish caught (the Old Boot doesn't count)
EXTERNAL meal()               // the meal eaten (Data.MEALS id) or ""

EXTERNAL set_flag(name, value)
EXTERNAL give(item, n)         // with a "Received" toast
EXTERNAL give_quiet(item, n)
EXTERNAL take(item, n)
EXTERNAL give_gold(n)
EXTERNAL take_gold(n)
EXTERNAL heal_all()
EXTERNAL start_quest(quest)
EXTERNAL set_step(quest, n)
EXTERNAL finish_quest(quest)   // gives the quest's rewards (Quests.json)
EXTERNAL learn(hero, skill)    // the hero learns a skill outside levels / crests (the ultimates)
EXTERNAL ng_plus()             // New Game+ round, 0 on the first journey

INCLUDE Village.ink
INCLUDE Journey.ink
INCLUDE Crests.ink
INCLUDE Life.ink
INCLUDE Harbour.ink
INCLUDE Frostpeak.ink
INCLUDE Undercroft.ink

-> END

// ------------------------------------------------------------------ opening
=== intro ===
~ start_quest("main")
> wait 0.4
> fade 0 1.6
> face player down
> wait 1.4
> banner 1
> wait 2.4
Seventy autumns have passed since the Lamplighters' Order kindled the *Sacred Lantern* of Thornbury...
The lantern has never gone out. It keeps the *ash mist* away from the valley and the harvest green.
Until this morning.
> face player right
> wait 0.5
alden: Strange... Why is the Sacred Lantern so dim? I filled its oil only last night.
> face player up
> wait 0.4
alden: And there's a grey mist over the old castle on the mountain... I must tell Elder Edric at once.
~ set_step("main", 0)
Tip: *WASD / arrow keys* or a gamepad stick to walk, hold *Shift* to run, *Space* to talk, *M* for the map, *Esc* for the menu. Keys and buttons can be changed in Settings ▸ Controls.
-> END

// ------------------------------------------------------------------ chests
=== found(item) ===
{
- item == "moss" && count("moss") == 1 && step("moss") < 0:
    alden: A stone wrapped in glowing moss... Gorm the smith might have a use for this.
- item == "hairpin" && step("hairpin") < 0:
    alden: A silver hairpin engraved with flowers... Someone from the village must have lost it.
- item == "lens" && step("lamplighter") < 0:
    alden: A thick curved piece of glass, like a slice of a great lamp. Someone at the harbour might know what it is.
- item == "lens":
    {member("vivienne"): vivienne: A piece of the Brinewatch lens! That's {count("lens")} of three.}
- item == "bottle" && step("bottle") < 0:
    alden: A sealed bottle with a letter inside, washed up by the tide... Someone is waiting for this.
- item == "bottle":
    alden: A sealed bottle, rolled letter and all. Wren's father's ship... I should bring it to her.
- item == "bell":
    alden: A great bronze clapper, green with salt. A bell's tongue. {step("bells") >= 0: Sister Maribel's chapel bell!}
- item == "oathblade":
    alden: The Oathblade. It's heavier than I thought... and warm, as if someone has only just put it down.
}
-> END
