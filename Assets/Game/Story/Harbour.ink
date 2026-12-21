// Saltmere Harbour, the Gullwing Coast and Brinewatch Isle (phase 4). The Harbour Road leaves Cloudvale in the
// south-east once Kael is in the party.
//   Personal stories: Mira "The Healer's Vow" (vow), Vivienne "The Last Lamplighter" (lamplighter).
//   Side quests: Nets in the Fog (nets), Message in a Bottle (bottle), A Taste of Home (taste),
//   The Night Bells (bells), Letters Across the Valley (letters).

=== trigger_saltmere_arrive ===
{flag("saltmere_seen"): -> END}
~ set_flag("saltmere_seen", 1)
> banner 7
> frame place:saltmere 30 34
> wait 1.2
Salt on the wind, gulls overhead, and the long grey roofs of a harbour town under the hills.
kael: Saltmere. I came through here once, years ago. Smells exactly the same — fish, tar and rain.
{member("mira"):
    mira: Alden... look at the chapel door. Those people waiting outside are coughing. All of them.
    alden: Sick? In the whole town?
    mira: I should speak with whoever keeps the chapel. If it's a fever, I might be able to help.
    ~ start_quest("vow")
}
{member("vivienne"):
    vivienne: And there — out on the island. A lighthouse. The Order built it, I'm sure of it... but its lamp is dark.
}
> follow
-> END

// ------------------------------------------------------------------ the town
=== npc_marlow ===
{
- done("letters"):
    marlow: Agnes's letter sits framed on my desk now. Sixty years late, but it arrived. That's what a harbour is for.
- step("letters") == 1:
    marlow: Well? Did she... did Agnes read it?
    -> letters_reply
- step("letters") == 0:
    marlow: The letter's for Old Agnes of Thornbury. Up the Harbour Road and through the valley — you can't miss the lantern.
- step("letters") < 0 && step("main") >= 3:
    marlow: You there — from the valley? I'm Marlow, harbourmaster. I've a letter that's waited longer than I've been alive.
    marlow: It came ashore in a sealed tin, addressed to *Agnes, Thornbury*. Sixty years ago. Nobody ever carried it up the road. Would you?
    -> letters_offer
- is_night():
    marlow: The lighthouse has been dark for thirty winters. Ships come in by lantern and prayer now.
- else:
    marlow: Welcome to Saltmere. The ferry to Brinewatch Isle leaves from the end of the long pier — Garrick runs it.
}
-> END

= letters_offer
* [We'll take it.]
    ~ give("letter", 1)
    ~ start_quest("letters")
    marlow: Bless you. It's from her sister, if the name on the back means anything. Maribel's grandmother, of all people.
* [Not now.]
    marlow: It's waited sixty years. It'll wait a few days more.
- -> END

= letters_reply
~ take("letter", 1)
{
- flag("letters_end") == 1:
    alden: She read it three times. Then she wrote this reply, and asked us to bring it to her sister's family.
    marlow: Her sister's family... that's Maribel at the chapel. I'll take it to her myself. You've done a kind thing.
- flag("letters_end") == 2:
    alden: She held it a long time. Then she said some things are better left sealed, and gave it back.
    marlow: ...I understand. Then it goes in the sea chest with the others. Thank you for trying.
- else:
    alden: Her eyes were tired, so we read it to her. Her sister forgave her, for leaving. She laughed and cried at once.
    marlow: Not how the post is supposed to work. But I'd wager it was better heard than read.
}
~ finish_quest("letters")
-> END

// Old Agnes of Thornbury reads (or doesn't) the letter (npc_granny diverts here).
=== granny_letter ===
granny: A letter? For me? All the way from Saltmere... that's my sister's hand. *Lysa*. Sixty years, and not a word.
granny: I left her to marry and never went back. I thought she hated me.
* [Hand it to her.]
    ~ set_flag("letters_end", 1)
    > wait 1
    granny: "...I was never angry, Aggie. Only lonely." Oh, you foolish girl. Oh, Lysa. Give me a quill, dear — I've sixty years of answer to write.
* [Read it to her.]
    ~ set_flag("letters_end", 3)
    alden: "Dear Aggie. I was never angry. Only lonely. Come and see the sea with me one day."
    granny: ...Read it again, dear. Slowly. My eyes aren't what they were, but my ears are fine.
* [Let her decide.]
    ~ set_flag("letters_end", 2)
    granny: No... no. Whatever it says, it's sixty years too late for her to hear my answer. Take it back to the harbour, dear. Let it rest.
- ~ set_step("letters", 1)
-> END

=== npc_nessa ===
{
- is_night():
    nessa: Evening! The Salted Gull's got a fire, a kettle and six dry beds. A night's rest is 30 gold.
- weather() == "storm":
    nessa: Shut that door before the wind takes the shutters! A night's rest is 30 gold — the storm's free.
- else:
    nessa: Welcome to the *Salted Gull*! Beds are 30 gold, and the kitchen does fish any way you like.
}
* [Stay the night (30 gold)]
    {gold() < 30:
        > sfx buzz
        nessa: Short on coin? Sell something to Oskar and come back, love.
        -> END
    }
    ~ take_gold(30)
    ~ heal_all()
    > sleep
    nessa: Up already? The gulls had you up, I bet. Breakfast is herring. It's always herring.
* [Order a meal]
    nessa: Bring me what the sea gives you, and a pinch of salt. I'll do the rest.
    > cook :: The Salted Gull
* [Any news?]
    {
    - not done("vow") && step("vow") >= 0:
        nessa: Half the town's down with the *brine fever*. Sister Maribel's run off her feet at the chapel.
    - not done("nets"):
        nessa: Garrick's boats come back empty. He swears something in the fog is cutting his nets.
    - else:
        nessa: Quiet week. The kind a harbour town prays for.
    }
* [Nothing]
- -> END

=== npc_oskar ===
oskar: Oskar's Wares! Rope, oilskin, cutlasses, and things you didn't know you needed until you saw them.
> shop saltmere :: Oskar's Wares
oskar: Fair winds!
-> END

=== npc_finn ===
{
- done("taste"):
    finn: Grandma said the snow trout tasted like the mountains she grew up in. She hasn't stopped talking about it.
- count("snowtrout") > 0 && step("taste") >= 0:
    ~ take("snowtrout", 1)
    finn: A real snow trout! From the frozen lake! Grandma's going to cry. Here — my best lure, and her recipe for salted herring.
    ~ set_flag("recipe_saltherring", 1)
    ~ finish_quest("taste")
- step("taste") < 0:
    finn: Grandma grew up in the mountains. She keeps saying the sea fish here taste of nothing but salt.
    finn: If you ever go up the *Frostpeak Trail*, could you catch her a *Snow Trout* through the lake ice? It would make her so happy.
    ~ start_quest("taste")
- else:
    finn: A Snow Trout, from the holes in the Mirrorfrost ice. Up the trail from the valley, past the lodge!
}
{caught("herring") == 0:
    finn: Oh — and you can fish right off this pier. Herring bite all day; lanternfish only after dark.
}
-> END

=== npc_wren ===
{
- done("bottle"):
    {
    - flag("bottle_end") == 1:
        wren: I keep Papa's letter under my pillow. He says he'll come home when the sea lets him. I can wait.
    - flag("bottle_end") == 2:
        wren: Mama and I read Papa's letter every night now. It's sad... but it's really him talking. That's the good part.
    - else:
        wren: I'm going to be a sailor like Papa. And I'm going to find where his bottle started.
    }
- count("bottle") > 0:
    wren: That's... that's a bottle! Is there a letter in it? Is it from Papa?
    alden: (The letter is from her father's ship... written the night it went down. He never came home.)
    -> bottle_choice
- step("bottle") < 0:
    wren: Every day I throw a bottle in the sea for Papa. His ship went out last winter. One day he'll throw one back.
    wren: The tide carries things to the *island*, Garrick says. Could you look for a bottle there? Please?
    ~ start_quest("bottle")
- else:
    wren: The tide carries things to Brinewatch Isle. Please look for Papa's bottle!
}
-> END

= bottle_choice
    * [Give it to her sealed. Let her mother decide.]
        ~ take("bottle", 1)
        ~ set_flag("bottle_end", 2)
        alden: It's for you and your mother, Wren. Open it together, all right?
        wren: Together. Okay. ...Thank you for finding it.
    * [Tell her he's still out there.]
        ~ take("bottle", 1)
        ~ set_flag("bottle_end", 1)
        alden: It says he misses you, and he's sailing as fast as he can. The sea is very big, Wren.
        wren: I knew it! I knew he'd write!
        {member("mira"): mira: (quietly) ...Alden.}
    * [Read it to her, all of it.]
        ~ take("bottle", 1)
        ~ set_flag("bottle_end", 3)
        alden: "My little Wren. If this finds you, be brave, and be kind to your mother. I will always be the wind in your sails."
        wren: ...He's not coming back. Is he.
        wren: ...Then I'll be the one who sails. For both of us.
    - ~ finish_quest("bottle")
    -> END

=== npc_maribel ===
{
- done("vow") && done("bells"):
    maribel: The fever is gone and the bells sleep at night. Saltmere owes you a great deal.
- step("bells") >= 1 && not done("bells") && count("bell") > 0:
    ~ take("bell", 1)
    maribel: The old clapper! It was the bell's tongue that rang at night — the drowned sailors were calling with it. Now it will toll for them properly.
    ~ finish_quest("bells")
- step("vow") >= 1 && not done("vow") && count("tidebloom") > 0:
    -> vow_cure
- step("vow") >= 0 && step("vow") < 1:
    -> vow_start
- step("vow") >= 1 && not done("vow"):
    maribel: The *Tidebloom* grows only in the tide pools of Brinewatch Isle... where Brinescale hunts. Please be careful.
- step("bells") < 0 && done("vow"):
    maribel: May I ask one more favour? Our chapel bell rings by itself at night. The old clapper was lost on the cliffs of the Gullwing Coast, years ago...
    maribel: I believe the bell is calling for it. Would you look?
    ~ start_quest("bells")
    ~ set_step("bells", 1)
- step("bells") >= 1 && not done("bells"):
    maribel: The old clapper was lost on the cliffs of the Gullwing Coast. North of the town, past the rocks.
- else:
    maribel: The Chapel of the Tides is open to all who come in from the sea. Rest a while.
}
-> END

= vow_start
maribel: Another traveller... forgive me, I can't even offer you a seat. Half of Saltmere has the *brine fever*.
{member("mira"):
    mira: I'm Mira, an acolyte from Thornbury. Let me help. What have you tried?
    maribel: Everything in my books. Salt baths, willow bark, prayers. The only cure the old texts name is the *Tidebloom* — a sea flower of Brinewatch Isle.
    maribel: But a great eel lairs in those pools. *Brinescale*. No one who has gone for the flower has come back with it.
    mira: Then we'll be the first. I made a vow when I took the acolyte's robe, Alden. To heal whoever asks. This is that vow.
    ~ set_step("vow", 1)
- else:
    maribel: If you know a healer, please — send them to the chapel.
}
-> END

= vow_cure
~ take("tidebloom", 1)
> fade 1 0.8
> wait 0.6
> fade 0 0.8
mira: Steep it in seawater, never fresh. Three drops on the tongue. The book was right, Maribel — look, the colour is already coming back.
maribel: You've saved this town. Your vow is kept, Sister Mira.
mira: Not kept. Just... begun. I understand it now — healing isn't only mending wounds. It's standing between the tide and the people on the shore.
> fx heal player 1.4
> sfx levelup
~ learn("mira", "tidevow")
Mira learned *Vow of the Tide* — her ultimate skill: it heals and cures the whole party, then keeps mending it.
~ finish_quest("vow")
-> END

// ------------------------------------------------------------------ the piers
=== npc_garrick ===
{
- done("nets"):
    garrick: Nets come back full since you sent those drowned fellows to their rest. The ferry's free for you, always.
- step("nets") == 1:
    garrick: Done it, have you? Then the fog'll be kinder to us. Here — something from the old sea chest.
    ~ finish_quest("nets")
- step("nets") < 0:
    garrick: Captain Garrick. I run the ferry to Brinewatch — just walk to the end of this pier.
    garrick: And if you've a sword to spare: something walks the coast in the fog and the night. *Drowned Sailors*, the old folk say. They cut my nets to ribbons.
    garrick: Lay four of them to rest and I'll make it worth your while.
    ~ start_quest("nets")
- else:
    garrick: The drowned ones walk the coast after dark, or when the fog rolls in. Lay four to rest.
}
-> END

// ------------------------------------------------------------------ the lighthouse (Vivienne)
=== npc_ysolde ===
{
- done("lamplighter"):
    ysolde: Every night I climb the stairs and every night it burns. Thank you, Lamplighter.
- step("lamplighter") == 2:
    {is_night():
        -> light_the_lamp
    - else:
        ysolde: The lenses are fitted. But a lighthouse is lit at dusk, child — come back after dark and we'll climb together.
    }
- step("lamplighter") == 1:
    {count("lens") >= 3:
        ~ take("lens", 3)
        ysolde: All three... polished and whole. I'd given up on ever seeing them together again.
        ysolde: Now the lamp only needs a flame — a Lamplighter's flame. Come to me after dark.
        ~ set_step("lamplighter", 2)
    - else:
        ysolde: {count("lens")} of three lenses. The others went where the Order went: the cliffs, the mountains, the dark under Emberhold.
    }
- step("lamplighter") < 0 && member("vivienne"):
    -> ysolde_meets_vivienne
- else:
    ysolde: I kept the lighthouse once. Thirty winters ago its great lens was broken into three, and no one in Saltmere can light it now.
}
-> END

= ysolde_meets_vivienne
ysolde: That coat... and that lantern at your belt. You're of the *Order*.
vivienne: The last of it. Vivienne. You knew the Lamplighters?
ysolde: I was their keeper here, on the isle. When the Order fell, the great lens was broken into three and carried away so no one could light a false beacon.
ysolde: One went to the *Gullwing cliffs*, one up the *Frostpeak Pass*, one into the vaults beneath *Emberhold*. Bring them back, and you could light it again.
vivienne: The last Lamplighter, lighting the last lighthouse. ...I can't think of anything I'd rather do.
~ start_quest("lamplighter")
-> END

= light_the_lamp
> fade 1 0.8
> teleport isle 0 0 right
> frame place:lighthouse 26 22 0 -2
> fade 0 1
ysolde: Up here, child. The stairs are the same as they were — only my knees have changed.
vivienne: The lenses fit together as if they were never apart... Now. Light, remember who lit you.
> camera low place:lighthouse 1.2 30
> fx light place:lighthouse 10
> sfx light
~ set_flag("lighthouse_lit", 1)
> world
> wait 1.2
> shake 0.2
> camera orbit place:lighthouse 16
The great lamp of Brinewatch catches — and a beam sweeps out across the dark sea, for the first time in thirty winters.
ysolde: ...There it is. Every ship within thirty miles can see that.
> camera close hero:vivienne 1.2
vivienne: Alden, I understand the Order at last. We were never keepers of one lantern. We were the people who keep lighting them, wherever the dark is.
> fx levelup player 1.4
> sfx levelup
~ learn("vivienne", "starfall")
Vivienne learned *Starfall Lantern* — her ultimate skill: the lighthouse's flame called down on every foe.
~ finish_quest("lamplighter")
> follow
-> END
