// Lantern Crests (Data.CRESTS) found at the crest stones, and the lairs of the mini-bosses (Data.LAIRS).
// The game calls crest_found(id) after the crest is added, lair(id) before the fight is offered.

=== crest_found(id) ===
{
- id == "bulwark":
    alden: A crest carved with a tower shield... It hums like the old castle bells.
    {member("mira"): mira: The Bulwark. The castle guard swore by it: stand in front, strike back.}
- id == "frost":
    alden: Frost gathers on the stone even in the sun. The crest inside is cold to the touch.
    {member("vivienne"): vivienne: Rimeweaver's mark. Patience, it says. The winter never hurries.}
- id == "dawn":
    alden: This one shines before I even touch it... like the first light over Thornbury.
    {member("mira"): mira: The Dawn. Grandmother said the first Lantern Keepers wore it.}
- id == "gale":
    alden: The wind won't stop circling this stone. A feathered crest sits in the hollow.
    {member("kael"): kael: Windrunner's crest! Hunters in the north tell stories about it. Never where the blow lands.}
- id == "shade":
    alden: The shadows lean toward the stone, not away from it. Strange...
    {member("kael"): kael: A Nightblade's mark. Strike from the dark, gone before they turn.}
- id == "ember":
    alden: The stone is warm, like a hearth left burning all night.
    {member("vivienne"): vivienne: The Ember. Fire that remembers who lit it. Handle it with care.}
- else:
    alden: An old crest, still glowing faintly.
}
-> END

=== lair(id) ===
{
- id == "silvergill":
    alden: The water here is too still... Something big is waiting below the surface.
    {member("kael"): kael: Ripples without wind. It's watching us.}
- id == "galecrest":
    alden: Feathers as long as my arm, scattered over the rocks. Its nest is up there.
    {member("mira"): mira: Careful, Alden. The wind itself seems to obey it.}
- id == "weaver":
    alden: Silk everywhere, thick as curtains. And the threads are moving...
    {member("vivienne"): vivienne: Don't touch the webs. Burn them, if you can.}
- id == "hollowhelm":
    alden: An empty suit of armour keeps watch over the old post. Empty... and still standing guard.
    {member("kael"): kael: No one's inside that helm. Doesn't seem to stop it.}
- else:
    alden: Something dangerous lives here.
}
-> END
