// The people of Thornbury and the roads around it. One knot per NPC id (npc_<id>).

=== npc_elder ===
{
- step("main") == 0:
    elder: Alden! I was about to send for you. You've seen it too, haven't you... The Sacred Lantern is fading.
    alden: Yes, Elder. And an ash mist is crawling down from the old castle on the mountain.
    elder: That castle is where the *Lamplighters' Order* once kept the first flame. When the Order broke apart, they sealed the gate and left a *Warden* inside.
    elder: If ash pours out of it, something has gone wrong with the Warden... and with the first flame.
    elder: They say a pupil of the Order still lives hidden in *Glimmerwood*, to the west. Only one of the Order can open that seal.
    elder: You keep the village lanterns, Alden. I am trusting this to you. Don't go alone — ask *Mira* to come. She is praying by the Sacred Lantern.
    elder: Take this. A little coin and medicine from the village.
    ~ give("tea", 2)
    ~ give_gold(150)
    ~ set_step("main", 1)
- step("main") <= 2:
    elder: Over the bridge lie the Windmere Hills. Follow the path to the crossroads. May the Light keep you both.
- step("main") < 6:
    elder: You found someone from the Order? Well done! Emberhold Castle is to the north-east — take the right-hand road at the crossroads.
- else:
    elder: The Sacred Lantern has never burned so bright. The whole village owes you its thanks, knights of Thornbury.
}
-> END

=== npc_mira_npc ===
{step("main") == 0:
    mira: Alden! Do you see it, the lantern... The Elder is looking for you.
    -> END
}
mira: The Elder wants you to go up to the old castle? Then I'm coming with you. Don't argue — who'll patch you up if you get hurt?
alden: I wasn't going to argue... Thank you, Mira.
mira: The chapel's prayers will shield us. Let's go, squire!
> join mira
~ set_step("main", 2)
Mira knows *Heal* and *Gentle Breeze*. In battle, strike an enemy's *weakness* to break its *shield*, then spend *Lantern Points (BP)* (←/→) for a stronger blow!
-> END

=== npc_guard ===
{
- not member("mira"):
    guard: The Elder's orders: nobody crosses the bridge while the ash mist is about. Not even you, Alden.
- step("main") <= 2:
    guard: With Mira at your side I can rest easy. Monsters have come down to the riverbank, so be careful! They say Dew Slimes fear fire and steel.
- else:
    guard: One day I'll ask the Elder to make you a true knight, Alden.
}
-> END

=== npc_hilda ===
{is_night():
    hilda: (through the shutters) We're closed for the night, dear! Come back after sunrise — or ask Bram at the inn for a bed.
    -> END
}
hilda: Welcome to Hilda's! Bread, medicine, armour... everything for the long road.
> shop hilda :: Hilda's General Store
hilda: Safe travels, my dears!
-> END

=== npc_smith ===
smith: Hmph! This is Gorm's forge. Say what you want quickly, the fire's hot.
- (menu)
+ [Buy weapons]
    > shop smith :: Gorm's Forge
    -> menu
+ [Temper and forge gear]
    smith: Bring me monster leavings and coin, and I'll make your iron sing. Up to +5, if you've the stuff for it.
    > forge :: Gorm's Forge
    -> menu
+ {step("moss") < 0} [Need a hand with anything?]
    smith: I want to forge a sword worthy of a knight. I need three *Glowmoss Stones* — they grow by the river, on the hills and in the forest.
    smith: Bring me all three and I'll forge you an *Ember Blade*. Free of charge!
    ~ start_quest("moss")
    -> menu
+ {step("moss") >= 0 && not done("moss")} [Glowmoss Stones ({count("moss")}/3)]
    {count("moss") >= 3:
        ~ take("moss", 3)
        smith: All three! Stand back...
        > fade 1 0.4
        > sfx hit
        > wait 0.3
        > sfx crit
        > wait 0.4
        > sfx fire
        > fade 0 0.4
        smith: There! The *Ember Blade* — always warm as forge coals. Hold it tight, knight!
        ~ finish_quest("moss")
    - else:
        smith: Only {count("moss")} so far. Glowmoss Stones sit in chests by the river, on the hills and in the forest.
    }
    -> menu
+ {done("moss")} [Just chatting]
    smith: How's the blade? Don't let it go cold, ha ha!
    -> menu
+ [Goodbye]
-> END

=== npc_bram ===
{
- is_night():
    bram: Evening, traveller! The fire's warm and the beds are made — a night's rest is only 20 gold.
- weather() == "rain" || weather() == "storm":
    bram: Come in, come in, out of that rain! A night's rest is only 20 gold — dry beds and hot soup.
- else:
    bram: Welcome to the Golden Goose! A night's rest is only 20 gold — warm beds, good ale, hot soup.
}
* [Stay the night (20 gold)]
    {gold() < 20:
        > sfx buzz
        bram: Out of coin? Well, this time it's on the house... just joking! Go earn a bit more.
        -> END
    }
    ~ take_gold(20)
    ~ heal_all()
    > sleep
    bram: Morning! Slept well? The whole lot of you look fresh as daisies!
* [Order a meal]
    bram: {meal() != "": Still full from the last one? A new dish replaces it, mind. | Hungry? One good meal lasts you a few fights. Bring me fish and herbs and I'll do the rest.}
    > cook :: The Golden Goose
* [Any news?]
    {
    - step("main") < 2:
        bram: When I was young, the knights of the Lamplighters' Order used to stop by. Red cloaks, silver lanterns at their belts... A grand sight.
    - step("main") < 4:
        bram: The minstrel says there's a stone Warden under the castle, three men tall. I don't believe a word... still, better safe than sorry.
    - else:
        bram: Last night blue fire flickered along the castle walls. Strange business.
    }
* [Nothing]
- -> END

=== npc_farmer ===
{
- step("slimes") < 0:
    farmer: Those Dew Slimes have trampled my barley to ruin! Young knight, could you get rid of *six* of them for me?
    ~ start_quest("slimes")
- not done("slimes") && step("slimes") >= 1:
    farmer: My fields are safe again! Thank you. Here's a little something from a farmer's purse.
    ~ finish_quest("slimes")
- not done("slimes"):
    farmer: Only {progress("slimes")} of 6 so far. They lurk along the riverbank and up on the hills.
- else:
    farmer: It'll be a fine harvest this year. Come by for pie when we bring it in!
}
-> END

=== npc_granny ===
{step("letters") == 0 && count("letter") > 0: -> granny_letter}
{
- done("hairpin"):
    granny: Every time I put up my hair I think of you. Safe roads, dear.
- count("hairpin") > 0:
    ~ take("hairpin", 1)
    granny: Oh, my hairpin! What a good child you are. Take this *Cloud Charm* — I stitched it myself.
    ~ finish_quest("hairpin")
- step("hairpin") < 0:
    granny: Dearie... I dropped my *silver hairpin* while gathering herbs on the hill. It was a gift from my late husband. Somewhere west of the path over the Windmere Hills...
    ~ start_quest("hairpin")
- else:
    granny: West of the path on the hill, dear. Near a big old tree, I think.
}
-> END

=== npc_kid ===
{
- done("firefly"):
    kid: I sleep great every night thanks to the firefly jar. Thank you!
- count("firefly") > 0:
    ~ take("firefly", 1)
    kid: Whoa! It's so bright! Here, have these — I found them by the river!
    ~ finish_quest("firefly")
- step("firefly") < 0:
    kid: Alden! I want a jar of fireflies from Glimmerwood for a night-light. Will you get me one? Please? Please?
    ~ start_quest("firefly")
- else:
    kid: Glimmerwood is to the west! They say the firefly jar is deep in the woods!
}
-> END

=== npc_girl ===
{
- step("main") >= 6:
    girl: The Sacred Lantern is shining again! There's a festival tonight!
- step("main") >= 3:
    girl: I heard there are fireflies as big as your fist in the forest. Will you catch me one, Alden?
- else:
    girl: Alden, Mira says when a monster's *guard is broken* it loses its turn and takes double damage!
}
-> END

=== npc_traveler ===
{step("main") < 3:
    traveler: I'm a wandering minstrel. Every monster has its own *weaknesses* — strike one and its sign appears above its head. Remember them.
- else:
    traveler: Save your *Lantern Points* while the monster's guard holds, then spend them all once it *breaks*. That was the old knights' secret.
}
{step("main") >= 1:
    traveler: Oh, and don't forget the *Lantern Shrines* along the road: rest there to recover fully, and record your journey.
}
-> END

=== npc_ranger ===
{
- step("main") < 3:
    ranger: A stranger with a bow chased a pack of Thorn Wolves up the hill. Sounds like a fight over to the north-east of the hills.
- step("main") < 4:
    ranger: Glimmerwood lies west of the crossroads. Thorn Wolves dread *Ice* and *Staff*. Go on, I hear them howling something fierce.
- else:
    ranger: The old castle is to the east. The Stone Sentinels there are tough, but *Wind* and *Tome* magic crumbles them.
}
-> END

=== npc_kael_npc ===
-> trigger_meet_kael

=== npc_vivienne_npc ===
-> trigger_forest_clearing
