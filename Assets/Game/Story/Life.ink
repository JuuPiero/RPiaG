// Village life (phase 3 of the roadmap): Old Wendel and fishing, the Lantern Sight scenes (sight_<npc>_<verb>:
// Ask = Alden, Mend = Mira, Barter = Kael, Read = Vivienne; GameManager offers them next to Talk while the hero is in
// the party, and hides a one-time scene once it set its flag of the same name), Campfire Talk at the shrines, and the
// Lantern Festival (fest_<npc> replaces npc_<npc> while it runs; festival_lantern / festival_wish at the Sacred Lantern).

// ---------------------------------------------------------------- Old Wendel the angler

=== npc_angler ===
{flag("wendel_rod") == 0:
    angler: Shh! You'll frighten the perch... Oh. Travellers. You've the look of folk who've never held a rod.
    angler: Name's Wendel. Fifty years on this bank, man and boy. Here — take my old spare, it's no use to me leaning on a fence.
    ~ set_flag("wendel_rod", 1)
    > sfx chest
    Received an *Old Fishing Rod*.
    Tip: Stand at the river's edge and press Confirm when the float dips, then press again while the marker crosses the gold zone.
    angler: Every fish keeps its own hours. Bring me news of what you catch and I'll make it worth your while.
}
- (menu)
+ [Fishing Log]
    > fishlog
    -> menu
+ {fish_kinds() >= 3 && flag("wendel_1") == 0} [Three kinds caught!]
    angler: Three kinds already? Ha! The river likes you. Take some lantern oil — the fish come up to look at a light after dark.
    ~ give("lanternoil", 2)
    ~ set_flag("wendel_1", 1)
    -> menu
+ {fish_kinds() >= 6 && flag("wendel_2") == 0} [Six kinds caught!]
    angler: Six! I didn't land six kinds till my beard went grey. Here... my lucky hook. Brass, from my father. It'll serve you better than it serves a fence post.
    ~ give("luckyhook", 1)
    ~ set_flag("wendel_2", 1)
    -> menu
+ {fish_kinds() >= 9 && flag("wendel_3") == 0} [Every kind in the valley!]
    angler: The Moonfin too? And a Frostscale? Then there's nothing in this river you haven't met.
    angler: Fifty years, and you did it in a season. Take this, and don't you dare tell Bram I've savings.
    ~ give_gold(500)
    ~ give("phoenix", 2)
    ~ set_flag("wendel_3", 1)
    -> menu
+ [Any tips?]
    {
    - season() == "winter":
        angler: Winter's when the Frostscale Char comes down from the mountain streams. Only now, mind. Come spring it's gone again.
    - is_night():
        angler: Night's for eels. After eight they slide out from under the bridge stones. And on clear autumn nights, in the deep pools... the Moonfin.
    - weather() == "storm" || weather() == "rain":
        angler: Rain stirs the bottom. The Stormwhisker only comes up in foul weather — big ugly brute, pulls like a mule.
    - hour() < 11:
        angler: Trout bite in the morning, before the sun's high. River spots, not the deep pools.
    - else:
        angler: {~The deep pools by the bridge hold the big ones — Pike, Carp, and things I've never seen.|Perch will take anything. Good fish to learn on.|The Golden Carp likes a warm afternoon in the deep pools. Patience.}
    }
    -> menu
+ [Goodbye]
-> END

// ---------------------------------------------------------------- the Lantern Sight

=== sight_angler_ask ===
alden: You talk about the Moonfin like an old friend, Wendel.
angler: ...My Elsie used to sit right there with her feet in the water. She swore she saw a fish shining like the moon, the autumn we married.
angler: Forty years I've looked for it. Never once. Maybe it only shows itself to people who still believe in such things.
alden: Then we'll catch it and bring it to you.
angler: Ha. You would, too. Here — the last of Elsie's lamp oil. She'd want it used.
~ give("lanternoil", 1)
~ set_flag("sight_angler_ask", 1)
-> END

=== sight_granny_ask ===
alden: You seem far away today, Agnes.
granny: Oh... Forty autumns ago my Harold baked a pie for the Lantern Festival, and burnt the whole bottom of it. We ate it anyway, laughing on the bench.
granny: Every year I make it the way he did — minus the burning. Here, dear, the recipe. Bram can make it for you, if he follows it properly.
~ set_flag("recipe_harvestpie", 1)
~ set_flag("sight_granny_ask", 1)
Tip: Bram the Innkeeper can now cook *Harvest Pie* (max HP +15 %, EXP +10 %).
-> END

=== sight_granny_mend ===
mira: Your hands are swollen, Agnes. May I?
granny: It's only the cold, dear. Old knuckles...
> fx heal npc:granny
> sfx heal
granny: Oh my. Oh my! I can close my fingers! I haven't threaded a needle since the summer...
granny: Take these tonics. I brew them for my knees, but you'll need them more than me now.
~ give("tea", 3)
~ set_flag("sight_granny_mend", 1)
-> END

=== sight_farmer_ask ===
alden: Something's weighing on you, Tobin.
farmer: Is it that plain? My boy went to the city last spring. Writes that he's doing well... but he never says he's coming home.
farmer: Every harvest I set a place for him. Foolish, I know.
alden: It isn't foolish. Write and tell him the barley came in. That's what he'll want to hear.
farmer: ...Aye. I'll do that tonight. Here, take some of the honey bread I baked for him.
~ give("ricecake", 3)
~ set_flag("sight_farmer_ask", 1)
-> END

=== sight_farmer_mend ===
mira: Your plough horse is favouring her left foreleg, Tobin.
farmer: Clover? She stepped in a slime hole a week ago. I can't afford the horse doctor from the city.
> fx heal npc:farmer
> sfx heal
mira: There. Rest her two days and she'll pull like a young mare.
farmer: Bless you, Mira. Your mother had the same hands. Take these — and herbs from the garden, as many as you can carry.
~ give_gold(80)
~ give("herb", 4)
~ set_flag("sight_farmer_mend", 1)
-> END

=== sight_kid_ask ===
alden: Pip, you've been chasing shadows all day. What's wrong?
kid: ...I don't like the dark. When the lantern got weak, the night got bigger. Nell says I'm a baby.
alden: Knights are afraid of the dark too. We just carry a light and walk anyway.
kid: Really? Then... then I'll carry one too! Here, you can have my best shell. It's lucky. Probably.
~ give("shell", 2)
~ set_flag("sight_kid_ask", 1)
-> END

=== sight_girl_read ===
girl: Vivienne, can you read this? It's from Papa. Mama reads it to me but she always stops and gets quiet.
vivienne: May I? ...He writes that the border fort is cold, that he keeps your ribbon in his helmet, and that he will be home before the first snow.
vivienne: And here, at the bottom: "Tell Nell the stars over the fort look just like the lanterns at home."
girl: ...He's coming home before the snow! Thank you! Here, it's holy water from the shrine, I was saving it.
~ give("dew", 1)
~ set_flag("sight_girl_read", 1)
-> END

=== sight_traveler_read ===
vivienne: That songbook is older than you are, minstrel. Those margins are written in the Order's hand.
traveler: You can read them? I bought it from a pedlar. I only play the tunes.
vivienne: This one isn't a song. It's a recipe the knights cooked on the road: wolf, wild herbs and a long slow fire. "Hunter's Stew, so that the first blow is ours."
traveler: Then it's yours. Give it to Bram — songs are for singing, stews are for eating.
~ set_flag("recipe_hunterstew", 1)
~ set_flag("sight_traveler_read", 1)
Tip: Bram the Innkeeper can now cook *Hunter's Stew* (ATK +12 %, act first in the opening round).
-> END

=== sight_traveler_barter ===
kael: Minstrel. You buy pelts and feathers for your travelling stall, don't you?
traveler: For the right price. What have you got?
- (offers)
+ {count("pelt") >= 2} [Two Wolf Pelts for a Phoenix Plume]
    ~ take("pelt", 2)
    ~ give("phoenix", 1)
    traveler: Done. Warm pelts sell well in the north.
    -> offers
+ {count("feather") >= 3} [Three Hawk Feathers for two Lantern Oils]
    ~ take("feather", 3)
    ~ give("lanternoil", 2)
    traveler: Quills for a hundred songs. A fair trade.
    -> offers
+ {count("duskwing") >= 2} [Two Dusk Wings for a Smoke Bomb]
    ~ take("duskwing", 2)
    ~ give("smoke", 1)
    traveler: Ugh. Fine. Someone in the city will want them.
    -> offers
+ [That's all]
    kael: Pleasure.
-> END

=== sight_hilda_barter ===
kael: Hilda. You sell remedies at seventy. What do you pay for slime gel?
hilda: Eight a jar, same as anyone.
kael: The alchemist in the city pays twelve. But we'd rather trade with a neighbour.
hilda: ...You're a hard one, hunter. All right, let's see what you have.
- (offers)
+ {count("slimegel") >= 3} [Three Slime Gels for a Lamplight Remedy]
    ~ take("slimegel", 3)
    ~ give("remedy", 1)
    hilda: Don't tell the others I did that.
    -> offers
+ {count("shell") >= 2} [Two Hard Shells for 60 gold]
    ~ take("shell", 2)
    ~ give_gold(60)
    hilda: The smith will buy these off me in a heartbeat.
    -> offers
+ {count("oldboot") >= 1} [One Old Boot for... anything?]
    ~ take("oldboot", 1)
    ~ give("antidote", 1)
    hilda: Get that thing out of my shop. Here, take an antidote and go.
    -> offers
+ [That's all]
    hilda: Come again. Or don't — my margins need the rest.
-> END

=== sight_smith_read ===
vivienne: Gorm. These runes on your anvil... did you cut them?
smith: Came with it. My grandfather won it in a dice game off a Lamplighter knight. Never knew what it said.
vivienne: "Iron remembers the hand that shapes it. Strike in light." It's a forging rite — they quenched blades in lantern oil and old iron from fallen sentinels.
smith: Sentinel iron! So that's why the old blades never rusted. Here, I've a lump of the stuff I could never work. Maybe now I can.
~ give("ironore", 2)
~ set_flag("sight_smith_read", 1)
-> END

=== sight_elder_read ===
vivienne: Elder, this ledger on your shelf — the Order's roll of knights?
elder: It was my father's. Nobody has been able to read it in fifty years.
vivienne: The last entry: "The lantern was lit by many hands, and must be kept by many hands. Let no single keeper hold it." ...Underlined three times.
elder: Many hands. Hm. Perhaps that is what we forgot, hiding behind one old light. Take this oil from the Order's stores. It should be used, not kept.
~ give("lanternoil", 2)
~ set_flag("sight_elder_read", 1)
-> END

=== sight_guard_ask ===
alden: You stand at this bridge day and night, Sir Roland. Don't you ever rest?
guard: If I leave it, what comes over it? I was a squire when the Order fell. I ran. I have been standing still ever since, to make up for it.
alden: The bridge is safer with us out there too. You don't have to hold it alone.
guard: ...Hm. Perhaps I could take my supper at the inn tonight. Take these antidotes — I keep a box for travellers. Mostly I keep them for no one.
~ give("antidote", 3)
~ set_flag("sight_guard_ask", 1)
-> END

=== sight_ranger_read ===
vivienne: Your map has notes in the margins, ranger. In three different hands.
ranger: My mother's, my grandmother's and mine. We've walked these hills for a hundred years.
vivienne: This mark here, east of the falls: "Den. Do not go alone." Underlined in all three.
ranger: The great beasts make their lairs where the old shrines were. Take these smoke bombs. If you go, you'll want a way out.
~ give("smoke", 2)
~ set_flag("sight_ranger_read", 1)
-> END

=== sight_bram_ask ===
alden: Why is it called the Golden Goose, Bram? I've never seen a goose here.
bram: Ha! My old dad won the sign in a card game, same as half this village won anything. The goose came with it, and promptly bit the mayor.
bram: We ate it the next Lantern Festival. Best roast the valley's ever had. Here — a loaf on the house, for asking a question nobody asks any more.
~ give("ricecake", 2)
~ set_flag("sight_bram_ask", 1)
-> END

// ---------------------------------------------------------------- Campfire Talk (shrine menu)

=== campfire ===
{is_night(): The fire crackles under the stars. Sparks drift up and vanish. | The fire crackles. Smoke curls away over the grass.}
{
- flag("ending") > 0 && flag("camp_after") == 0:
    -> camp_after
- member("mira") && flag("camp_mira_1") == 0:
    -> camp_mira_1
- member("kael") && flag("camp_kael_1") == 0:
    -> camp_kael_1
- member("vivienne") && flag("camp_vivi_1") == 0:
    -> camp_vivi_1
- member("kael") && member("vivienne") && step("main") >= 5 && flag("camp_all_1") == 0:
    -> camp_all_1
- season() == "winter" && member("mira") && flag("camp_winter") == 0:
    -> camp_winter
- festival() && flag("camp_festival") == 0:
    -> camp_festival
- else:
    -> camp_banter
}

=== camp_mira_1 ===
mira: Alden... do you remember my mother's hands? They glowed when she healed someone. Like a lantern behind paper.
alden: I remember. She healed my knee when I fell off the mill wall. I told everyone I'd fought a wolf.
mira: Ha! You were seven. My light is so much weaker than hers. I'm afraid I'll reach someone who needs it and it won't be enough.
alden: It was enough for Clover the plough horse. And for Agnes's hands. One at a time, Mira.
mira: ...One at a time. All right.
~ set_flag("camp_mira_1", 1)
-> END

=== camp_kael_1 ===
kael: You're staring, knight.
alden: You always sit with your back to the fire. Facing the dark.
kael: Hunters do. The fire blinds you. My father taught me that — the night the wolves came for our camp, he was the only one who could see them.
kael: He held them off till morning. Didn't come through it.
mira: I'm sorry, Kael.
kael: Don't be. He'd have liked you lot. Loud, soft-hearted, terrible at sneaking. ...Get some sleep. I'll watch.
~ set_flag("camp_kael_1", 1)
-> END

=== camp_vivi_1 ===
vivienne: Do you know what the Lamplighters wrote above the door of their library? "A light shared is not halved."
alden: You read their books like letters from friends.
vivienne: They are, in a way. Everyone I knew in the forest was a hundred years dead. Their books were the only voices that answered.
vivienne: ...This is nicer. Voices that answer back, and argue about whose turn it is to fetch water.
kael: It's Alden's turn.
alden: It is not!
~ set_flag("camp_vivi_1", 1)
-> END

=== camp_all_1 ===
mira: When all this is over... what will you do?
kael: Hunt. Sleep in a bed for a week. Hunt again.
vivienne: Open the Order's library to anyone who wants to read. Teach Pip his letters, if he'll sit still.
alden: I think I'll stay in Thornbury. Help Gorm at the forge. Fish with Wendel. Light the lantern every autumn.
mira: That sounds like the best adventure of all.
~ set_flag("camp_all_1", 1)
-> END

=== camp_winter ===
mira: Brr! Move up, Kael, you're hogging the warm side.
kael: There is no warm side. It's winter.
mira: Then the warm side is next to you. Move up.
alden: The Frostscale Char are running in the river, Wendel says. Fish soup tomorrow?
kael: ...Now that's worth getting up for.
~ set_flag("camp_winter", 1)
-> END

=== camp_festival ===
alden: You can hear the music from the square even out here.
mira: Bram's playing the fiddle again. Badly. Every year.
{member("kael"): kael: I'm not dancing. | mira: Come on, Alden. One dance and then we'll go see the lanterns.}
~ set_flag("camp_festival", 1)
-> END

=== camp_after ===
mira: It's strange. The lantern's lit, the ash is gone... and I miss the road already.
{member("kael"): kael: The road will still be there. So will we.}
{member("vivienne"): vivienne: Many hands, the Order wrote. I think we were the hands.}
alden: Let's sit a while longer. Nobody's waiting for us tonight.
~ set_flag("camp_after", 1)
-> END

=== camp_banter ===
{
- member("kael") && member("mira"):
    {~kael: Mira, that's my third bread roll you've taken.|mira: Kael, you snore. Did you know you snore?|kael: The stew's burning. ...Who was meant to be stirring?|mira: Look, a shooting star! Make a wish, all of you!}
- member("vivienne"):
    {~vivienne: The fire burns blue at the base. Ash in the wood... we're close to the old places.|vivienne: Alden, you're holding the book upside down.|vivienne: The stars here are the same ones the Order mapped. Some things last.}
- member("mira"):
    {~mira: Remember when we built a fire like this behind the mill and Edric caught us?|mira: My feet ache. Tell me a story, Alden. A short one.|mira: It's peaceful out here, isn't it? You'd never know anything was wrong.}
- else:
    The fire is warm, and the night is quiet.
}
-> END

// ---------------------------------------------------------------- the Lantern Festival

=== festival_lantern ===
{flag("ending") > 0:
    The Sacred Lantern burns bright over the square. Villagers queue with paper lanterns, lighting them from its flame before letting them go.
- else:
    The Sacred Lantern burns low this year, but villagers still light their paper lanterns from it, one by one, and let them drift up into the dark.
}
Tip: Light a Sky Lantern and let it go as the warm air lifts it — press Confirm inside the gold zone three times.
-> END

=== festival_wish ===
{member("mira"): mira: I wished for my light to be enough. ...Don't laugh.}
{member("kael"): kael: I didn't wish for anything. ...Fine. Good hunting. For all of us.}
{member("vivienne"): vivienne: I wished that someone reads about us in a hundred years and smiles.}
alden: I wished that we'd all be here again next year.
-> END

=== fest_hilda ===
hilda: Candied apples, sky lanterns, festival charms! Everything at festival prices — which is to say, higher. It's tradition!
> shop festival :: Festival Stalls
-> END

=== fest_smith ===
smith: No forging tonight. Tonight Gorm drinks cider and arm-wrestles the farmer. Loser buys the next round.
{flag("sight_smith_read") > 0: smith: Strike in light, eh? I've been striking in cider.}
-> END

=== fest_farmer ===
farmer: The barley's in, the pies are out, and the smith owes me a cider! Best festival in years.
{flag("sight_farmer_ask") > 0: farmer: I wrote to my boy, like you said. He's coming for the winter!}
-> END

=== fest_kid ===
kid: I'm going to let my lantern go higher than everyone's! Nell says hers will reach the moon. That's impossible. Probably.
-> END

=== fest_girl ===
girl: {flag("sight_girl_read") > 0: Papa will be home before the snow! I'm wishing for him on my lantern. | Look at all the lanterns! It's like the stars came down to the square!}
-> END

=== fest_granny ===
granny: Have a slice of pie, dears. Harold's recipe. Not burnt this year — well, only a little.
~ give_quiet("candyapple", 1)
-> END

=== fest_traveler ===
traveler: A song for the season's end! ...No? A song anyway. "The light was lit by many hands..." Your Vivienne taught me that one.
-> END

=== fest_elder ===
elder: Every autumn we send our wishes up after the old light, so it is never alone in the dark. It is the oldest custom in the valley.
{flag("ending") > 0: elder: And this year, thanks to you, it has much to light the way.}
-> END

=== fest_bram ===
bram: Festival special! Everything's half price — except the ale, which is double. Try the Harvest Pie if you've got the recipe out of Agnes. She guards it like a dragon.
-> END
