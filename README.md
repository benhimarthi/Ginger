# Gangle (placeholder name)

A 2D game prototype where movement comes from inverse kinematics and physics. Babylon.js draws everything with circles, boxes and triangles.

## Commands

- `npm install`, then `npm run dev`: open `/play.html` (play the character), `/` (hit reaction bench) or `/leg.html` (single leg bench)
- `npm test`: movement, physics and layer checks
- `npm run build`: one self-contained page per bench, in `dist/`

## Controls

| Action | Controller | Keyboard |
| --- | --- | --- |
| Move | Left stick (light push walks, full push runs) or D-pad | A and D, or arrows |
| Run | Stick all the way, or left trigger | Shift |
| Sprint | Right trigger | E |
| Crouch | B / Circle, or stick down | S or down arrow |
| Crawl: hold crouch. On hands and knees, or flat on elbows and belly under something lower than 0.88 m (down to 0.58 m), backwards where there is no room to turn. Crouched, he goes down by himself in front of a very low gap. Crouch again or jump gets him up once there is room | Hold B / Circle | Hold S or down arrow |
| Jump (hold to charge, let go to jump) | A / Cross | Space, W or up arrow |
| Leap to the next platform: jump while running at a gap. The landing takes up the speed it came with: a hop runs on, more puts a hand down, a lot takes a roll. Just short, it grabs the edge and pulls itself up | A / Cross | Space, W or up arrow |
| Dash forward: closes the distance at once. Twice: a slide and out of it a roll. The fastest moves (that roll, the quick handspring and the recovery after a blast) leave shadows behind | RB / R1 | R |
| Dash back, still facing the same way. Twice: a quick back handspring (40% movement mastery; below that a longer dash). Each dash takes 10 seconds to come back, the second press is part of the same use, and a press that does nothing costs nothing | LB / L1 | Q |
| Edge: letting go of the stick on the way up he stays hanging. Towards the wall or up climbs, away leans out and jump then leaps off, a tap on crouch drops. Walking over a high edge crouched he climbs down and hangs. A ledge along a wall: left and right go hand over hand, jump leaps on | Left stick, A / Cross, B / Circle | A and D, W, Space, S |
| Water: left and right swim (run: the crawl), crouch dives, up comes up, jump is a kick; at the far wall he holds the edge, and pushing on or jump climbs out; the blue bar is his breath | Left stick, B / Circle, D-pad up, A / Cross | A and D, S, W, Space |
| Shoot: a tap draws the pistol and shoots at the nearest one. Hold it to aim with the right stick, the mouse or a finger dragged off the button, let go to fire | Press the right stick | J |
| Pause menu: places to go, sliders, help | Start | Esc or P |
| Rope: jump at it to hang on. Left and right swing it, from a standstill too. Up climbs it, holding crouch slides down. Jump lets go, with a backflip from 40% movement mastery, a tap on crouch drops | A / Cross, left stick or D-pad | Space, A and D, W or up arrow, S |
| Grappling hook: a tap throws it at the nearest target. Hold it to aim: everything in reach is marked, point with the right stick, the mouse, or a finger dragged off the button (or put on the scene), and let go to throw. Aimed while he stands, he first braces himself against the line for up to 5 s: a press lets it pull him, holding it down puts tension on the line, up to twice the speed when let go; crouch or jump lets go of it. Pulling on at full tension for .4 to 1.5 s more tears the hook out (every pull also wears the rope, `src/domain/body/line.ts`: worn through it snaps, and he ties on a spare one or looks for a coil, `COIL_AT`): with half the mastery he staggers back, with less he lands on his back. Full tension takes 75% mastery: with less he may trip, or be pulled right into the wall. The ground (1.5 m away or more; with something in the way, the last spot in front of it): it drags him over it at 9 to 13 m/s depending on mastery, sliding on his feet, to stop there, or to run on with the stick held; jump leaps off the line, and it can be thrown again on the way. In the air it pulls him down feet first and on into the slide; a long fall he is already in still hurts. It goes up slopes and cliffs as well, with his feet against them; too steep to stand, he hangs on the line there for 1.6 to 5 s, and can throw again, jump off, or let go with crouch. Below 50% mastery he keeps his feet only for so long (some luck is in it): then he sways, trips and is dragged on by the hand, which costs health by the metre. An edge: it pulls him up there. A bare wall or ceiling: he is pulled to it and holds on for 1.6 to 5 s depending on mastery, then slides down or drops; from there he can throw again, jump off, or let go with crouch. A ring: Then as on a rope, but up winds the line in and holding crouch lets it out. Again while swinging: on to the next ring | X / Square | H |
| Ladder: walk against it or press up at its foot to climb, crouch climbs down. From above, crouch at the edge steps onto it. Jump lets go backwards, and jumping at it catches it. Run climbs faster | Left stick or D-pad, A / Cross | A and D, W or up arrow, S, Space |
| Flip: standing, a backflip backwards; running, it flies on; sprinting, a front flip. It goes from anywhere, at its own risk: off an edge it turns as often as fits, then falls. Below 40% movement mastery it is a gamble: he mostly comes down on his back or head, and obstacles are vaulted | Y / Triangle | F |

## Layers

Dependencies point inwards only. `test/architecture/layers.test.ts` fails if a file breaks this.

| Folder | What it holds | May use |
| --- | --- | --- |
| `src/domain` | Maths, IK, anatomy, terrain, and the character's brain (`body/`), which decides the pose it wants | nothing else |
| `src/physics` | Rigidbodies, joints, colliders and hit reactions (planck) | domain |
| `src/render` | Drawing (Babylon.js) | domain |
| `src/input` | Controller, keyboard and on-screen pad, joined into one set of commands | domain |
| `src/app` | The bench pages, which connect the rest | all of the above |

## One tick

1. Input becomes commands for the brain (`domain/body/body.ts`).
2. The brain plans feet, trunk and limbs, and produces a wanted pose.
3. The puppet (`physics/puppet.ts`) drives the rigidbodies towards that pose. Hits weaken its muscles.
4. The views draw where the rigidbodies really are.

## Movement styles

`src/domain/style` holds movement taken from references, as joint angles over one stride: the walk and the run from a drawn pose sheet, the sprint from a video. It never plays back by itself: the brain blends its procedural movement towards it before inverse kinematics and physics, so feet still follow the ground. The sprint uses all of it; the run uses its arms and legs but little of its forward lean. `Body.style` sets the strength, 0 being purely procedural.

Jumps charge while the button is held. Hard landings go into a roll (`roll.ts`) or a deep crouch. Pressing crouch while running rolls as well. The button is a switch (`stay-low.ts`): he stays low until it is pressed again, or until he jumps, flips, dashes or bursts into a sprint; pressed at a run it is a roll, and he comes out of that on his feet, or, at a low gap, as many rolls as it takes to the other side (`tumble-under.ts`); pulling the stick down crouches only while held, and on ladders and ropes the button works while held. Low, he goes down on one knee when standing, and has a crouched walk, and a crouched run with run held (`style/crouch.ts`, from recordings; the run is worked out from the walk). Pressing sprint in a crouch, or letting go of crouch with run or sprint held, bursts out of it leaning far forward.

An explosion (`domain/blast.ts`) puts a force on the character. With enough mastery of movement for that force it turns to face the blast and works the force off in back handsprings (`handspring.ts`), each using up a share, until none is left; that also takes most of the damage off. Otherwise it is thrown and lies limp.

Getting up (`getup.ts`) follows two filmed references, one from lying on the front and one from lying on the back, and starts from however the body really lies. Mastery sets its pace: about 3 seconds with none, 2 halfway, 1.3 with all of it.

Jump at an obstacle no higher than the chest gets over it (`Body.tackle`): walking climbs (`moves.ts`), running close to it vaults (dive onto straight arms, knees to the chest, legs shot out in front; an obstacle 1.6 to 2.9 m long is run up to, then crossed in a few low steps with a leap off the far edge), running from up to about a second away does a flip (`flip.ts`), backwards at a run and forwards at a sprint (both feet together, push off, one turn, both feet down). Something taller is climbed by its edge (`scale` in `moves.ts`): up to 2.4 m by jumping up to it, up to 3.2 m by running up the wall. Both go through the four poses of a drawn sheet: foot and hand on the wall, stretched with one hand reaching, tucked hang, propped on straight arms. Anything above that is a wall. Flying into a wall is a crash, unless `Body.control` (the player's skill, 0 to 1) is high enough for the speed: then the character lands on the wall, and jump kicks off it.

Slopes: the body leans with the hill and loses speed on it. Climbing, a run turns into a walk between 22 and 33 degrees (`HIKE`). Above 40 degrees (`HOLD` in `body.ts`) the feet no longer hold: the character slides unless the player keeps pushing uphill. Then it climbs on all fours, each hand holding one spot until the body has passed it. Above 60 degrees (`LIMIT`) nothing holds and it slips back.

The rope is a chain of small weights (`src/domain/rope.ts`). Hanging on it (`src/domain/body/swing.ts`) the body is the weight of a pendulum: it brings its own speed, the player's pushes add to the swing, and letting go gives the speed back.

Ways up a tall obstacle are read off six filmed climbs (`src/domain/body/climbs.ts`), as tables of where hips, feet and hands are at each moment:

- standing in front of it: jump to the edge, step up the wall foot by foot, chest over, a leg kicks out behind, crouched on top;
- running: a foot on the wall, push down, hang tucked, prop up (`scale` in `moves.ts`, after a drawing);
- beside a brick wall, over a gap: a running jump goes along the wall until the grip gives out, and a kick carries it on (`wallrun.ts`);
- sprinting: the run goes on up the wall and over without hanging;
- caught by the edge after a leap: from 40% mastery both legs are thrown up in front and the body folds over the edge, below that foot by foot;
- at a platform with nothing underneath (`SLABS` in `terrain.ts`): the legs swing through below it and up in front, straight out, then back and over the edge (`freehang`);
- below 40% mastery it comes off the edge crawling, if the top is level for 3 m and the stick is still held.

Beyond the pit there is a course of seven of them: two climbs, a leap, a third climb, and leaps back down. Platforms count as ground (`Decks` in `terrain.ts`) only for a body that is above them; from below they are a ceiling.

There are four rolls (`src/domain/body/roll.ts`), each after a reference recording: `sprint` (at a sprint, and out of the forward dash), `run`, `stand` (slower than a run) and `land` (out of a landing).

Crawling (`src/domain/body/creep.ts`) places every limb by its share of a round, so hands and knees stay where they were put.

The grappling hook (`src/domain/body/grapple.ts`) catches rings (`RINGS`), edges, ceilings and upright walls within 9 m with nothing in between (`aim.ts`). Over the ground it drags him (`tow.ts`). To all other things but rings it pulls him (`zip.ts`), and on bare surfaces he holds on by hands and feet (`cling.ts`). On a ring it is the same swing with a line that winds itself in until the feet are clear. The dive into water (`plunge.ts`, `DIVE`) follows a reference recording: over the standing foot, off flat, legs together, in head first.

A rope is climbed with the legs below 40% mastery (knees up, push, reach) and with the arms alone above.

Running raises dust where each foot comes down, more at a sprint (`src/domain/dust.ts`, drawn by `src/render/dust-view.ts`). It is made of circles that swell and shrink, and lies just behind the ground, which cuts it off level. A landing at 4 m/s or more throws a cloud out to each side, bigger the harder it is; `Puppet.landed` tells how hard, for a loose body too. A dash, or sliding down a slope, leaves a low trail behind the feet. Flying into a wall throws off sparks, and a grenade near the ground drives a row of spikes out of it (`src/domain/shards.ts`, `src/render/shard-view.ts`). `src/app/play/debris.ts` tells them all what just happened.

Every part of the body except the hips has its own damage, 0 to 100 (`src/domain/wounds.ts`). A blast adds to all of them by their own distance, less when it handsprings away; hits by hand add a little but never tear anything off. At 100 the joint breaks (`Puppet.sever`) and the part goes on as loose rigidbodies, with everything that hangs on it: one part per blast, two in a very strong one. Without health, without its head, or cut through the trunk, it is dead until it is mended. Landing faster than 8.5 to 11.5 m/s (by mastery) costs 14 health for every m/s above that and hurts the legs, or whatever hits the ground when it falls limp. A jump that still has a long way down past its top turns into the falling movement. With one arm it runs and jumps as before, but climbs worse: about half as fast on a ladder or rope, 40 cm less reach, and pulling itself up over an edge it sinks back twice below 40% mastery, once below 80% (`Move.falters`); on a rope the hand slips slowly down. Without arms it cannot climb, hang or handspring, on one leg it hops (`src/domain/body/hop.ts`), without legs it crawls (`src/domain/body/crawl.ts`). This damage does not heal by itself: `Puppet.mend` puts everything back.

Hand grenades: a `Toss` (`src/domain/body/toss.ts`) goes through reach, pin, wind, hurl and after; `lob` works out how to throw it to a place, `Toss.path` draws the arc, and `Puppet.throwGrenade` makes it a rigidbody. `Body.lost` is one he had to let go of with the pin out.

Drawing: every shape is a `Flat` in a `Batch` (`src/render/batch.ts`), one mesh for all that moves, one for what does not and one for what is see-through; `Shapes.ease` lowers the sharpness when the graphics chip cannot follow.

What a gun can do besides: `MODES`, `heat` and `stuck` in `Gun`. Attachments (`src/domain/body/attachments.ts`) are pieces of their own: each has a slot, says which guns it fits, and turns one `Firearm` into another; `Gun.kind` is the gun with all of them on, `Gun.base` the bare one. A new one needs an entry there and a look in `src/render/gun-looks.ts`. Who is hit reacts by where it hurts: `Puppet.wince`.

Hand to hand: `src/domain/combat`.

- `machine.ts`: a state machine, always in one state, with a table of ways out of it. `fighter.ts` is the one everybody who fights has: rest, ready, guard, wind, strike, hold, recover, hurt. With somebody after him he guards by himself when idle or stepping back (`alert` in `body.ts`); every blow caught wears the guard (`wear`), and an empty one breaks for a moment. The throw (`domain/combat/heave.ts`): down on bent knees, up slowly out of the legs, arched back and over; the other one is held at the hips and lies over the shoulder, and the rest of him hangs from there (`Puppet.hoist`). What one sees and feels of a blow is in `app/play/impact.ts` and `render/impact-view.ts`, all by its weight: time nearly stops for a moment, the picture jolts (not with reduced motion), the edge of the limb that strikes is pulled out into fine straight lines packed like hair (`smear.ts`) and leaves long ones behind it, a burst shoots out the way of the blow and melts into soft smoke, whoever is hit is squeezed flat and pale for a moment with a tuft of such lines behind him, and for the hardest there are soft rings of smoke, lines all around and stones off the ground. The last blow of a combination (`hurls` in `style.ts`) sends somebody flying when the one before it got through too: `Puppet.fling`, fast at first and slowed by the air; the forward dash then chases him (`Body.chase`), and `tally.ts` counts the blows in a row for the picture. Three moves in a row or more are a combination, and after it he is out of breath for a while (`Fighter.winded`): he can defend himself but not strike. Until then whoever is hit is caught in it from the second blow on (`Fight.catches`, `Fighter.caught`); only the dash back gets him out. Dodge pressed in time (`Fight.evades`) and the blow goes past him: on the spot he bends under it, leans back from it or hops over it, blow after blow; towards the other one he slips past to behind him (`Body.slipPast`), and his next blow sends that one flying. A parry (`Fighter.parry`, a button of its own) knocks a blow aside and leaves whoever struck off his balance. The hook (`Body.bait`, `Fight.snares`) catches somebody a little away and drags him in, off his balance; off somebody who stands still or holds his guard it bounces, any movement and he is caught (`Body.unhookable`); parried in the last moment it is the other way round, and in a fight it has to wait 8 s. Two blows at the same moment clash and cancel each other out, but a kick beats a punch (`Fight.clashes`). A dash into somebody on his feet ends there (`Fight.rams`) and leaves him off his balance (`Fighter.unbalance`): no guard for a few seconds. Into a guard it is the other way round: who dashed bounces off (`Body.rebuff`), off his own balance. One who is thrown trails lines too, and where he lands they spray along the ground. No line has a colour or an outline. A blow on a guard that holds pushes him back by its force: a light one a step, a hard one makes him slide on both feet (`Body.braceFor`). Every blow takes him forward (`steps`): a kicking foot comes down ahead (`Feet.comeDown`), the body goes after it, and the next kick is the other leg's. A flip kick (`flips`) hands the body to a `Flip` with its own shape and only keeps the clock; a `leaps` kick hops off the kicking foot. A blow drives whoever takes it back on his feet; only a lot of damage in a short time (`FLOORS` in `puppet.ts`) puts him down, and two who fight keep an arm's length (`SPACE` in `fight.ts`).
- `style.ts`: a `Style` is a set of moves and the graph that says which button leads from one to the next: the combinations. `FISTS` is the first; a sword or a spear is another one. `into` = pressing on towards him close up; punch and kick together are `throw`. A button that is held gives a charged blow (`held`), and with all the strength in it the moves of `series` one after the other; from half of it on (`Fighter.steady`) nothing stops him. Hit, he cannot strike back for half a second (`Fighter.dizzy`); in the middle of his own blow it is a counter-hit (`Fighter.open`), a blow into thin air takes longer to come home (`whiffed`), later blows in a row are worth less (`Tally.worth`), and who gets up is safe until he stands (`Puppet.risen`). A dodge is a state of the fighter, not a move. `up` and `air` are the moves with the stick up and off the ground. `ease.ts` is the curve every blow follows: gather, burst, settle. In a fight the feet shuffle (`Feet.shuffles`): they never pass each other.
- `blades.ts`: sword, spear and knife. Each is a `Blade` (length, grip, how he holds and wears it) with a `Style` of its own, whose moves have a `cut`: where the hand is drawn back to, where it goes and where the point looks. `src/domain/body/wield.ts` moves the blade along that and puts both hands on it; `Puppet.blade()` is where it really is, and `Fight.strikes` tests the whole edge and the way of its point. `reach` is what the partner reckons with.
- `decisions.ts`: a decision tree. `sparring.ts` has the tree of whoever fights back; it presses the same buttons as a player.
- `src/domain/body/fists.ts` turns the state into places for fist and foot, and inverse kinematics does the rest. `Fight.strikes` looks at what the real limb touches, and `Puppet.struckBy` is what that does to a body.

What guns leave behind: `Litter` (`src/domain/litter.ts`) has the empty cases and dropped magazines that bounce and lie there, and the bullet holes; `Flashes.strike` throws the sparks where a bullet hits. `laser` and `scope` in `Firearm` say what helps him aim.

Muzzle flashes: `FLASHES` (`src/domain/flash.ts`) says for every firearm what its fire, sparks and smoke look like and how far its light reaches; `Batch.lamps` lets that light fall on the shapes around it.

Limp bodies: `LIMP` (`src/physics/parts.ts`) holds the human joint limits; they close in from the pose he fell in (`Puppet.slacken`, `close`), and `withhold` turns back what a hard knock pushed past them.

Rockets: a `Firearm` with `rocket` fires a bullet that speeds up and goes off (`Shots.booms`); `Fight` hands each explosion to the player's next step (`Puppet.booms`), which is where grenades go off too, so everybody near feels it.

Vehicles: a `Vehicle` (`src/domain/vehicle/vehicle.ts`) is what the driver asks of it: gas, brakes, his weight. Each kind is a `Spec`; a new one needs a spec and a look in `src/render/vehicle-view.ts`. `Garage` (`src/physics/garage.ts`) has them as rigidbodies in a world of their own, a hull on two sprung wheels, and writes back where they are. `Ride` (`src/domain/vehicle/ride.ts`) is his pose on it, done by the same inverse kinematics as everything else; `Body.rideOn` decides when he is thrown off, and `Fight.runsOver` what happens to whoever is in the way. The road is `TRACK` in `terrain.ts`, right of `EDGE`.

Machine gun: a `Heavy` (`src/domain/body/heavy.ts`) stands in the world, not on his back. `Body.mounts` lists them; `Body.tend` brings his feet to his place behind it or carries it, `Body.manOn` puts his hands on it. `Heavy.hurt` takes explosions, `Heavy.wreck` is what is left of it, and `Heavy.mend` puts another one in its old place.

Firearms: a `Gun` (`src/domain/body/gun.ts`) is held by the arms' inverse kinematics while hips and legs go on with what they do (`leaned` in `trunk.ts` bends only the back; standing, `Feet.wide` steps into a stance with the feet apart and stays there; moving away from the target he walks backwards, `Body.backing`; while he aims he walks fast but does not run, only from 80% mastery on a little); what makes one type differ from another is its `Firearm` (rounds, time between shots, a bolt or a pump to work by hand or not, pellets, automatic fire, time to load, kick, spread, power, speed and range of its bullets, how he holds it and where he wears it). The character carries up to five (`CARRIES`, `Body.guns`); so far there are a pistol on the thigh and a carbine, a shotgun and an AK-47 on the back (`PISTOL`, `CARBINE`, `SHOTGUN`, `AK47`). K (Switch, or press the left stick) puts one away and takes the next. Hold J (Shoot, or press the right stick) to aim, let go to fire; a tap shoots at the nearest one. Bullets (`src/domain/shots.ts`) fly at 75 m/s; `src/physics/fight.ts` joins the bodies, each with its own world, and lets a bullet meet their rigidbodies: `Puppet.shot` knocks that part, wounds it and costs health (head 100, chest 34, belly 30, hips 28, leg 9 to 16, arm 9 to 12). A leg hit twice gives way. Bodies do not collide with each other yet.

Sounds: `src/app/play/foley.ts` watches the body like the dust does (feet and hands that come to rest, jumps, landings, turns of a flip, the rope, blasts) and `src/sound/player.ts` plays the recordings in `src/sound/clips` (made with ElevenLabs, cut to single steps and knocks). Several takes of a sound are numbered; add a file to add a take. The Sound slider turns them down or off.

At the far right of the course stands a tower 16 m high with a ladder (`TOWER` in `src/domain/terrain.ts`), to try deadly falls.

A ladder (`src/domain/ladder.ts`) is climbed by one number, the height of the hips: hands and feet follow from it, each on its own rung, a hand moving with the opposite foot (`src/domain/body/rungs.ts`). So climbing down is climbing up backwards, and it can stop and turn round anywhere. More mastery climbs faster.

Jump poses are in `src/domain/body/air.ts`. After five reference videos:

- running, a tap: a hurdling leap, front leg shot out, the other folded under and stepping through;
- running, charged a little: feet first, both legs up in front, leaning back (further with more mastery), down on one foot and on;
- running, charged more than 60%, from 40% mastery and with clear level ground ahead: headlong onto the hands and over into a roll (`plunge.ts`). Without the mastery it goes feet first and rolls after landing;
- walking off an edge: one foot pushes off, the other leg steps out, both land together, arms held out in front. In a longer fall (over about 1.5 m) the arms fly up, the shins trail and the legs pass each other before they reach for the ground. Either way it squats on the spot on both feet and only walks on once the legs have taken it up;
- jumping down from at least 0.8 m: the body stretches like a bow with the arms up, then lands deep with both hands on the ground.

With a wall, a gap, a platform or a rope in reach, a running jump keeps the arms ready in front instead. On level ground, standing or walking, it is a two-footed jump.

The simulation runs at a fixed 120 steps per second and never touches the screen, so the tests run without a browser.

## Planned for the final game

- Movement mastery grows with practice: the more often the character does a movement, the better that movement is mastered. Until then it is one slider in the menu of the movement bench (`Body.control`, 0 to 1).

## Wingsuit

`src/domain/body/glide.ts`: jump once more in the air spreads it, once more folds it. Lift and drag come from how he holds himself against the air, so a dive gives speed and pulling up turns it into height. In flight the hook slings him on (`slings` in `aim.ts`, `reel` in `body.ts`) without folding the wings. The line also flings him off the end of a ramp. `CLIFF` and `RAMP` are at the far left of the course.

## Soft ground

`SOFT` in `terrain.ts`: areas of earth and sand with a `firm` value, the load the hook bears there. Too much load (`loads` in `body.ts`) and it slips out after a moment, on the way or while he is still charging.

In flight with speed, the stick kept back starts a loop (`round` in `glide.ts`); below `ROUND` mastery he may lose it upside down.
