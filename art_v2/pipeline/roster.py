"""Roster: name -> (role, family, size, description).  family: hum (OpenPose humanoid pose), beast, blob, flyer.
size: S/M/L/XL sets in-cell figure height.  Every unit holds an item upright in the raised right hand when armed (matches the shared pose)."""
R = []
def u(name, role, fam, size, desc): R.append(dict(name=name, role=role, fam=fam, size=size, desc=desc))

# ---- heroes: melee
u('knight', 'hero', 'hum', 'M', 'armored knight in polished steel plate armor with blue tabard and plumed helm, holding a longsword upright in right hand')
u('paladin', 'hero', 'hum', 'M', 'holy paladin in white and gold plate armor with a winged helm, holding a glowing mace upright in right hand')
u('deathknight', 'hero', 'hum', 'M', 'undead death knight in spiked black armor with glowing green eyes and tattered cape, holding a rune greatsword upright')
u('samurai', 'hero', 'hum', 'M', 'samurai in red lacquered armor with horned kabuto helmet, holding a katana upright in right hand')
u('barbarian', 'hero', 'hum', 'L', 'muscular barbarian with fur pelts, braided hair and war paint, holding a huge battle axe upright')
u('berserker', 'hero', 'hum', 'L', 'wild berserker with scars, horned iron helm and bare chest, holding a two-handed axe upright')
u('pirate', 'hero', 'hum', 'M', 'swashbuckling pirate with tricorn hat, red coat and eyepatch, holding a cutlass upright')
u('bandit', 'hero', 'hum', 'M', 'masked bandit with brown hood and leather armor, holding a curved dagger upright')
u('rogue', 'hero', 'hum', 'S', 'agile rogue in dark green hooded leather armor with twin daggers, holding a dagger upright')
u('ninja', 'hero', 'hum', 'S', 'black ninja with face mask and red scarf, holding a katana upright')
u('assassin', 'hero', 'hum', 'S', 'hooded assassin in purple and black leathers with metal bracers, holding a long dagger upright')
u('templar', 'hero', 'hum', 'M', 'crusader templar knight in white surcoat with red cross and great helm, holding a broadsword upright')
u('gladiator', 'hero', 'hum', 'M', 'arena gladiator with bronze helmet, shoulder guard and sandals, holding a short sword upright')
u('viking', 'hero', 'hum', 'L', 'viking warrior with horned helmet, braided beard and round shield on back, holding a battle axe upright')
u('duelist', 'hero', 'hum', 'S', 'elegant duelist with feathered hat and teal coat, holding a rapier upright')
u('dwarf_warrior', 'hero', 'hum', 'S', 'stout dwarf warrior with big braided orange beard and iron helm, holding a warhammer upright')
u('spearman', 'hero', 'hum', 'M', 'town guard spearman in chainmail and blue cap, holding a long spear upright')
u('lancer', 'hero', 'hum', 'M', 'dragoon lancer in teal armor with winged helmet, holding a long lance upright')
u('monk', 'hero', 'hum', 'M', 'martial monk in orange robes with wrapped fists and shaved head, holding a wooden bo staff upright')
u('streamer_jester', 'hero', 'hum', 'S', 'exclusive streamer jester mage in blue hat, orb in hand')
u('frost_assassin', 'hero', 'hum', 'M', 'hooded frost assassin with ice spear and skull charm')
u('skeleton_blue_mage', 'monster', 'hum', 'S', 'skeleton mage in blue wizard hat with crystal staff')
u('jester', 'hero', 'hum', 'S', 'jester in red and yellow motley with bell hat, holding a jester scepter upright')
# ---- heroes: ranged / casters
u('ranger', 'hero', 'hum', 'M', 'forest ranger in green cloak with hood and quiver, holding a longbow upright')
u('crossbowman', 'hero', 'hum', 'M', 'crossbowman in leather armor with a brown cap, holding a crossbow upright')
u('archer', 'hero', 'hum', 'M', 'elven archer in light silver-green armor with long ears, holding a recurve bow upright')
u('hunter', 'hero', 'hum', 'M', 'rugged hunter in fur-trimmed coat with a feathered cap, holding a hunting rifle upright')
u('engineer', 'hero', 'hum', 'S', 'goggled engineer in brass-trimmed leather apron, holding a big wrench upright')
u('bard', 'hero', 'hum', 'M', 'traveling bard in a colorful feathered hat and tunic, holding a lute upright')
u('mage', 'hero', 'hum', 'M', 'wizard in blue robes and pointy hat with a long white beard, holding a glowing orb staff upright')
u('cleric', 'hero', 'hum', 'M', 'cleric in white and gold robes with a holy symbol, holding a sun-topped staff upright')
u('priest', 'hero', 'hum', 'M', 'priest in long cream and green robes with a hood, holding a golden crook staff upright')
u('medic', 'hero', 'hum', 'M', 'field medic in white coat with red cross armband and satchel, holding a healing wand upright')
u('druid', 'hero', 'hum', 'M', 'druid in leaf-and-bark robes with antler headdress, holding a gnarled wooden staff upright')
u('shaman', 'hero', 'hum', 'M', 'tribal shaman with feather cloak, bone mask and beads, holding a totem staff upright')
u('necromancer', 'hero', 'hum', 'M', 'necromancer in black and purple robes with a skull pauldron, holding a skull-topped staff upright')
u('warlock', 'hero', 'hum', 'M', 'warlock in dark red hooded robes with glowing sigils, holding a twisted horned staff upright')
u('witch', 'hero', 'hum', 'M', 'witch in a purple pointed hat and dress, holding a broomstick upright')
u('pyromancer', 'hero', 'hum', 'M', 'pyromancer in crimson and orange robes with flame motifs, holding a fiery staff upright')
u('cryomancer', 'hero', 'hum', 'M', 'ice mage in pale blue frosted robes with a snowflake crown, holding an icicle staff upright')
u('stormcaller', 'hero', 'hum', 'M', 'storm mage in teal and yellow robes with lightning motifs, holding a lightning rod staff upright')
u('alchemist', 'hero', 'hum', 'S', 'alchemist with goggles, green coat and potion belts, holding a bubbling flask on a staff upright')
u('sage', 'hero', 'hum', 'M', 'elder sage in star-patterned indigo robes with a long beard, holding a crescent moon staff upright')
u('summoner', 'hero', 'hum', 'M', 'summoner in white and turquoise robes with floating rune rings, holding a crystal rod upright')
u('elementalist', 'hero', 'hum', 'M', 'elementalist in multicolored robes with four small gems, holding a gem-topped staff upright')
# ---- humanoid monsters
u('orc_warrior', 'monster', 'hum', 'L', 'green orc warrior in spiked iron armor with tusks, holding a notched cleaver upright')
u('masked_orc', 'monster', 'hum', 'L', 'orc with a tribal bone mask and red war paint, holding a big spiked club upright')
u('goblin', 'monster', 'hum', 'S', 'small green goblin with big pointy ears and ragged clothes, holding a crude dagger upright')
u('goblin_shaman', 'monster', 'hum', 'S', 'goblin shaman with a feathered headdress and bone necklace, holding a skull staff upright')
u('kobold', 'monster', 'hum', 'S', 'small reptilian kobold with orange scales and a tiny helm, holding a spear upright')
u('skeleton', 'monster', 'hum', 'M', 'skeleton warrior with rusty helmet and ribcage, holding a rusty sword upright')
u('skeleton_mage', 'monster', 'hum', 'M', 'skeleton mage in tattered purple robes, holding a bone staff upright')
u('zombie', 'monster', 'hum', 'M', 'shambling green zombie in torn clothes, holding a rusty pipe upright')
u('bigzombie', 'monster', 'hum', 'XL', 'huge bloated zombie brute with stitched skin, holding a tree trunk club upright')
u('ghoul', 'monster', 'hum', 'M', 'pale hunched ghoul with long claws and torn rags, holding a bone shard upright')
u('ogre', 'monster', 'hum', 'XL', 'giant ogre with a huge belly and loincloth, holding a massive wooden club upright')
u('troll', 'monster', 'hum', 'XL', 'mossy gray stone troll with tusks, holding a boulder club upright')
u('cyclops', 'monster', 'hum', 'XL', 'one-eyed cyclops giant in animal hides, holding a huge tree club upright')
u('minotaur', 'monster', 'hum', 'XL', 'muscular minotaur with bull head and golden nose ring, holding a double axe upright')
u('golem', 'monster', 'hum', 'XL', 'stone golem made of mossy boulders with glowing eyes, holding a rock hammer upright')
u('iron_golem', 'monster', 'hum', 'XL', 'riveted iron golem with glowing furnace chest, holding a steel hammer upright')
u('scarecrow', 'monster', 'hum', 'M', 'haunted scarecrow with a pumpkin head and straw body, holding a pitchfork upright')
u('wraith', 'monster', 'hum', 'M', 'ghostly wraith in a tattered dark hooded cloak with glowing eyes, holding a spectral scythe upright')
u('shade', 'monster', 'hum', 'M', 'shadowy shade of black smoke with white eyes, holding a dark blade upright')
u('lich', 'monster', 'hum', 'M', 'lich in ornate dark robes with a crowned skull face, holding a crystal skull staff upright')
u('chort', 'monster', 'hum', 'M', 'small horned red chort demon with hooves and a tail, holding a pitchfork upright')
u('imp', 'monster', 'hum', 'S', 'tiny mischievous imp with horns and bat ears in orange-red skin, holding a tiny trident upright')
u('demon', 'monster', 'hum', 'XL', 'large horned demon with red skin and black armor plates, holding a flaming sword upright')
u('lizardman', 'monster', 'hum', 'M', 'lizardman warrior with green scales and tribal armor, holding a trident upright')
u('gnoll', 'monster', 'hum', 'M', 'hyena-headed gnoll in leather scraps, holding a bone axe upright')
u('bandit_boss', 'monster', 'hum', 'L', 'big scarred bandit chief with eyepatch and fur coat, holding a heavy cleaver upright')
u('ice_golem', 'monster', 'hum', 'XL', 'frozen ice golem made of blue crystal with frost, holding an ice club upright')
u('fire_golem', 'monster', 'hum', 'XL', 'molten lava golem with glowing cracks, holding a molten hammer upright')
u('treant', 'monster', 'hum', 'XL', 'ancient treant tree creature with bark skin and leafy hair, holding a thick branch upright')
u('werewolf', 'monster', 'hum', 'L', 'hulking werewolf with gray fur and torn pants, holding a rusty chain upright')
u('vampire', 'monster', 'hum', 'M', 'pale vampire lord in black and red cape with a high collar, holding a ruby-tipped cane upright')
u('demonking', 'monster', 'hum', 'XL', 'towering demon king with big curved horns, black crown and flaming cape, holding a huge dark greatsword upright')
u('mummy', 'monster', 'hum', 'M', 'bandaged mummy with glowing eyes and gold collar, holding a sand scepter upright')
u('harpy_warrior', 'monster', 'hum', 'M', 'feathered harpy warrior woman with talons and tribal armor, holding a spear upright')
# ---- beasts (side view facing right)
for n, d, s in [('wolf', 'gray wolf snarling', 'M'), ('rat', 'giant brown rat with long tail', 'S'), ('boar', 'tusked wild boar charging', 'M'),
                ('bear', 'huge brown bear on four legs', 'L'), ('panther', 'black panther with glowing yellow eyes prowling', 'M'),
                ('spider', 'giant purple spider with eight legs', 'M'), ('scorpion', 'giant red scorpion with raised stinger tail', 'M'),
                ('beetle', 'giant armored blue beetle with horn', 'M'), ('serpent', 'giant green serpent coiled with fangs', 'L'),
                ('worm', 'giant sandworm with ringed segments and a toothy maw', 'L'), ('hydra', 'three-headed green hydra on four legs', 'XL'),
                ('crocodile', 'large crocodile with open jaws', 'L'), ('lion', 'maned lion roaring', 'M'), ('drake', 'small wingless red drake lizard', 'L'),
                ('dire_wolf', 'huge dire wolf with spiked collar', 'L'), ('crab', 'giant orange crab with big claws', 'M')]:
    u(n, 'monster', 'beast', s, d + ', full body side view facing right')
# ---- blobs (front view)
for n, d, s in [('slime', 'cute green slime blob with big eyes', 'M'), ('mushroom', 'walking red-capped mushroom monster with tiny legs', 'M'),
                ('eyebeast', 'floating beholder eye monster with tentacles', 'L'), ('mimic', 'treasure chest mimic with tongue and teeth', 'M'),
                ('toad', 'fat poison toad with warts', 'M'), ('swampy', 'mossy swamp creature of mud and vines', 'L'),
                ('iceelem', 'floating ice elemental of jagged blue crystals', 'M'), ('ooze', 'purple toxic ooze blob dripping', 'M'),
                ('ghost', 'friendly-looking white ghost with a tail', 'M'), ('jelly', 'blue jellyfish blob with tentacles', 'M'),
                ('rock_elemental', 'rock elemental floating boulders with glowing core', 'L'), ('pumpkin', 'jack-o-lantern pumpkin monster with vines', 'M')]:
    u(n, 'monster', 'blob', s, d + ', full body, front view')
# ---- flyers (front view, wings spread)
for n, d, s in [('bat', 'giant vampire bat with wings spread', 'M'), ('harpy', 'harpy bird woman with big feathered wings spread', 'M'),
                ('gargoyle', 'stone gargoyle with bat wings spread and horns', 'L'), ('dragon', 'large red dragon with wings spread, front view', 'XL'),
                ('flamesprite', 'small fire sprite with flame wings and an ember body', 'S'), ('wyvern', 'green wyvern with wings spread', 'L'),
                ('wisp', 'glowing blue wisp spirit with tiny wings', 'S'), ('imp_flyer', 'flying winged imp with bat wings', 'S'),
                ('phoenix', 'fiery phoenix with wings spread', 'L'), ('wasp', 'giant wasp with translucent wings and a stinger', 'M')]:
    u(n, 'monster', 'flyer', s, d + ', full body')
if __name__ == '__main__':
    import collections, json; print(len(R), collections.Counter(r['fam'] for r in R)); json.dump(R, open('/tmp/roster.json', 'w'), indent=1)
