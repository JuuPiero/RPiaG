// Frostpeak Pass: Frosthollow Lodge, the Mirrorfrost Lake and the Wyrmcrown summit (phase 4). The Frostpeak Trail
// leaves Cloudvale in the north once Vivienne is in the party.
//   Personal story: Kael "The Hunter's Return" (hunter).
//   Side quests: Lost on the Pass (lost), Pelts for the Hut (pelts).

=== trigger_frost_arrive ===
{flag("frost_seen"): -> END}
~ set_flag("frost_seen", 1)
> banner 10
> frame place:lodge 34 30
> wait 1.2
Snow to the knees, wind like a knife, and the smoke of a single chimney far up the road.
{member("vivienne"): vivienne: Frostpeak Pass. Snow lies here in midsummer — the old maps call it the roof of the valley.}
{member("kael"):
    kael: ...I know that chimney. Frosthollow Lodge. I left these mountains swearing I'd never walk this road again.
    alden: Kael?
    kael: Someone up there taught me to shoot. I owe her a visit — and probably an apology.
    ~ start_quest("hunter")
}
> follow
-> END

=== trigger_wyrmcrown ===
{flag("wyrmcrown_seen"): -> END}
~ set_flag("wyrmcrown_seen", 1)
> banner 12
> frame place:summit 26 26
> wait 1
> camera wide place:summit 3 -40
A ring of standing stones crowns the peak, white with rime. In its centre, something long and pale lies coiled — and breathing.
> camera close hero:kael 1
{member("kael"): kael: The Rimewyrm. Sigrun's old quarry. It took her eye, and it took my courage. Not today.}
> follow
-> END

=== npc_brann ===
{
- done("pelts"):
    brann: Warmest winter the lodge has had in years. Those pelts are in every bed.
- step("pelts") == 1:
    brann: Four Frost Pelts! Now the hut by the lake can be lined for the winter. Here — a coat I sewed for a man who never came back for it.
    ~ finish_quest("pelts")
- step("pelts") < 0:
    brann: Welcome to Frosthollow Lodge, the last fire before the summit. Brann's my name.
    brann: Shelter hut by the lake needs lining before the deep snows. Bring me four *Frost Pelts* — the Snowmane wolves have them — and I'll pay you in something warm.
    ~ start_quest("pelts")
}
* [Rest by the fire (20 gold)]
    {gold() < 20:
        > sfx buzz
        brann: No coin? Sit by the fire a minute then. But only a minute.
        -> END
    }
    ~ take_gold(20)
    ~ heal_all()
    > sleep
    brann: Wind's dropped. Good day for the climb, if there is such a thing.
* [Trade]
    > shop lodge :: Frosthollow Lodge
* [Any news?]
    {
    - not done("lost") && step("lost") >= 0:
        brann: Hale went down to the lake three days ago to check his traps. Hasn't come back. I'm too old for that road.
    - not done("hunter"):
        brann: The wyrm's been seen on the crown again. Sigrun hasn't slept since.
    - else:
        brann: The lake's frozen solid. The Mirror Pike bite on clear nights, if you've the patience.
    }
* [Nothing]
- -> END

=== npc_sigrun ===
{
- done("hunter"):
    sigrun: Every morning I look up at the crown and there's nothing there but stone. I'd forgotten it could look like that.
- step("hunter") == 2 && count("wyrmscale") > 0:
    -> hunter_end
- step("hunter") >= 1:
    sigrun: The Rimewyrm coils in the stone ring on the summit. Bring me a scale and I'll believe it's done.
- member("kael") && step("hunter") >= 0:
    -> hunter_meet
- else:
    sigrun: I hunt this pass alone. Keep out of the way of the wolves and you'll keep your fingers.
}
-> END

= hunter_meet
sigrun: ...Kael. You've grown. Still hold the bow too tight, I'll bet.
kael: Sigrun. I — I ran. When the wyrm took your eye, I ran down the mountain and didn't stop until the valley.
sigrun: You were fourteen. I'd have been more worried if you'd stayed. But you came back up. Why?
kael: Because these people taught me what it's like when someone doesn't run. I'm going to the crown. I'm going to finish it.
sigrun: Then go. The wyrm hates fire and it hates a steady hand. Bring me back a scale.
~ set_step("hunter", 1)
-> END

= hunter_end
~ take("wyrmscale", 1)
sigrun: ...Still cold. Still sharp. It's really dead.
kael: You taught me how to draw. Today I learned how to stand. I don't think I'm the boy who ran any more.
sigrun: No. You're a hunter of Frostpeak. Here — the last thing I can teach you. Don't aim at the beast. Aim at the sky above it, and let the arrows fall.
> fx wind player 1.4
> sfx levelup
~ learn("kael", "skypiercer")
Kael learned *Skypiercer* — his ultimate skill: five arrows from above, each breaking an extra shield.
~ finish_quest("hunter")
-> END

=== npc_hale ===
{
- step("lost") < 0:
    hale: Oh, thank the stars — people! I'm Hale. I came down to check my traps and the snow came in and... I can't feel my fingers. I don't know which way the lodge is.
    alden: The lodge is up the road. Can you walk?
    hale: If I had something hot in me. Brann sells broth... could you bring me some *Lodge Broth*?
    ~ start_quest("lost")
- count("warmbroth") > 0:
    ~ take("warmbroth", 1)
    hale: Ahh... warmth. I can feel my toes again. I'll make for the lodge now — take this, I found it under the ice by my traps.
    ~ give("snowtrout", 1)
    ~ finish_quest("lost")
    > fade 1 0.6
    > world
    > fade 0 0.6
- else:
    hale: Some *Lodge Broth*, please... Brann at the lodge sells it.
}
-> END
