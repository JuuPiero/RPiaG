// The main road: the bridge, Kael on the hills, Vivienne in Glimmerwood, the castle seal, the Ashen Warden and
// the ending. One knot per EventTrigger id (trigger_<eventId>).

=== trigger_bridge_guard ===
{member("mira"): -> END}
guard: Hold on, Alden! The Elder's orders: nobody crosses the bridge right now.
{step("main") == 0:
    alden: (I should see Elder Edric first.)
- else:
    alden: (The Elder told me to bring Mira along. She's by the Sacred Lantern.)
}
> walk player 0 3 3
-> END

=== trigger_meet_kael ===
{member("kael"): -> END}
> spawn cap1 ashcap 40 npc:kael_npc -2.2 -1
> spawn cap2 ashcap 40 npc:kael_npc -2.6 1.2
> face npc:kael_npc left
> pose npc:kael_npc battle
> frame npc:kael_npc 13 32
> wait 0.6
> camera close npc:kael_npc 0.9
kael: Tch, these mushrooms sprout faster than I can shoot them! Hey, you two! Lend a hand!
> camera medium player 0.7
alden: Mira, with me!
> despawn *
> join kael
> battle ashcap,dewslime,ashcap noescape :: Fight the Ash Caps alongside Kael!
> follow
kael: Phew... Thanks. I'm *Kael*, a hunter from the northern mountains. I've been tracking a pack of Thorn Wolves.
kael: These beasts aren't natural. Every one of them came out of the ash mist around the castle on the mountain.
mira: That's where we're going! But the castle gate is sealed — first we have to find someone from the Lamplighters' Order in Glimmerwood.
kael: Glimmerwood? The wolves ran that way too. Then I'll come with you — I owe you both one, anyway.
Kael fights with a *Bow*, and knows *Venom Arrow* and *Arrow Rain*. His *Hunter's Eye* (level 4) reveals every weakness of an enemy!
~ set_step("main", 3)
-> END

=== trigger_forest_clearing ===
{member("vivienne"): -> END}
{not member("kael"):
    alden: Howling, very close... And someone was shouting for help on the hills earlier. We should go back to the Windmere Hills first.
    > walk player 3 3 3
    -> END
}
> spawn alpha alphawolf 48 npc:vivienne_npc 0 -3.6
> spawn wolf1 thornwolf 48 npc:vivienne_npc -2.8 -1.6 flip
> spawn wolf2 thornwolf 48 npc:vivienne_npc 2.8 -1.6
> face npc:vivienne_npc up
> pose npc:vivienne_npc battle
> frame npc:vivienne_npc 15 34
> wait 0.8
vivienne: Back! I'm warning you... my fire still burns hot!
> camera low actor:alpha 0.5
> sfx ko
> shake 0.4
alphawolf: GRRRAAAOOO!!
> camera wide npc:vivienne_npc 1
kael: Grimfang, the pack leader! That's the beast I've chased for three days!
alden: She's in danger. Charge!
> despawn *
> battle thornwolf,alphawolf,thornwolf boss noescape :: Grimfang, the Pack Leader, attacks!
> follow
vivienne: You... you're good. I am *Vivienne*, the last pupil of the *Lamplighters' Order*.
vivienne: I came into the woods for the *Lantern Seal* my master hid here. The ash drove the wolves mad; they have hunted me since yesterday.
mira: Then you can open the castle seal? The Sacred Lantern of our village is dying...
vivienne: The first flame in the castle feeds every lantern in the valley. If your lantern is failing, the *Warden* who guards that flame has been swallowed by the ash.
vivienne: I'll come with you. With the Lantern Seal in hand, the seal on the castle gate is no trouble for me.
> join vivienne
~ give("seal", 1)
Vivienne wields a *Tome* and the spells *Fire*, *Ice* and *Light*. Emberhold Castle lies to the east — take the right-hand road at the crossroads.
~ set_step("main", 4)
-> END

=== trigger_ruins_gate ===
{flag("seal_broken"): -> END}
{not member("vivienne"):
    alden: A curtain of blue light bars the gate. Touching it numbs my hand... We need someone from the Lamplighters' Order.
    > walk player -2 3 3
    -> END
}
> camera medium place:gate 1.4
vivienne: Here it is, my master's seal. Everyone, stand back a little.
> camera low place:gate 1.6 -25
> play hero:vivienne cast 1.6
> sfx magic
> fx light place:gate 1.5
> shake 0.5
> wait 1.2
> sfx break
> fade 1 0.25
~ set_flag("seal_broken", 1)
> world
> fade 0 0.5
vivienne: The gate is open. Beyond it lies the castle yard, and then the Sanctum — where the first flame is kept.
kael: The ash reeks in there. Get ready before we go in — there's a lantern shrine right in the yard.
> follow
~ set_step("main", 5)
-> END

=== trigger_sanctum ===
{flag("warden_defeated") || step("main") < 5: -> END}
> spawn boss warden 96 place:arena 0 -2
> frame place:arena 20 30 0 2
> fx ash place:arena 3 -2
> sfx fire
> wait 1
> camera low actor:boss 2.4
warden: ...WHO... DARES TREAD IN THE SANCTUM...
vivienne: Warden! I am Vivienne, pupil of the Lamplighters' Order. Where is the first flame?
warden: THE ORDER... ABANDONED ME... SEVENTY WINTERS... I KEPT THE FLAME ALONE... AND LONELINESS TURNED TO ASH...
> camera close actor:boss 0.6
> shake 0.3
warden: IF NO ONE NEEDS THE FLAME... THEN ASH SHALL COVER ALL!
mira: He isn't a monster... he is suffering.
> camera over player 1
alden: Then we'll set him free. Everyone — for Thornbury!
> despawn *
> battle warden boss noescape music=boss :: Morcant, the Ashen Warden!
~ set_flag("warden_defeated", 1)
-> ending

// ------------------------------------------------------------------ the ending
=== ending ===
> spawn boss warden 96 place:arena 0 -2
> tint actor:boss 1.4 1.3 1.1
> frame place:arena 18 30 0 2
> fx light place:arena 2.5 -2
> music ending
> camera orbit actor:boss 14
> wait 1
warden: ...Light... so warm. How long has it been since I felt such warmth...
vivienne: The Order never abandoned you. I am here. And from now on, all of Thornbury will keep the flame with you.
warden: Then... carry this *Ember Seed* back to your village. As long as someone lights the lanterns... I shall never be alone again.
> fx sparkle place:arena 2 -2
> sfx light
> wait 0.8
> despawn *
~ set_step("main", 6)
> fade 1 1.2
~ set_flag("ending", 1)
> lantern on
> teleport lantern -2.5 3.5 up
> fx light place:lantern 3
> camera high place:lantern 0
> wait 0.6
> fade 0 1.4
> camera wide place:lantern 5
That night, the Ember Seed was laid in the heart of the Sacred Lantern.
elder: Look! The flame burns as bright as the day the Order first came here. The ash mist is gone!
mira: We did it, Alden. Can you see it?
kael: I meant to head south... but I'll stay for the village festival first. I hear Bram's ale is excellent.
vivienne: I will stay in the valley. The Lamplighters' Order needs new blood. Alden... will you be the first knight of the new Order?
alden: A knight of the Lamplighters' Order... I accept!
elder: Then tonight, Thornbury celebrates! To the keepers of the flame!
~ finish_quest("main")
> fade 0.6 1
Far beneath Emberhold, under the Undercroft, a stair that had been sealed for three hundred years cracked open.
> credits
> fade 0 0.6
> save_prompt
> fade 1 0.8
> title
-> END
