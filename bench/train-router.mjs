// node bench/train-router.mjs         fits the sorting model and writes plugins/autoroute/lib/model.mjs
// node bench/train-router.mjs --cv    checks it: each third of the data is sorted by a model that never saw it
// The same Node version gives the same file every time. The data, router-data.jsonl, is made-up messages labelled by the rubric below.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const lib = path.join(here, '..', 'plugins', 'autoroute', 'lib');
const { SLOTS, groupMap, sentences, shape } = await import(pathToFileURL(path.join(lib, 'text.mjs')));

const DOMAINS = ['other', '3d', 'ui', 'gameplay', 'hard', 'mechanical'];
const SIZES = ['small', 'substantial', 'many'];
const HEADS = [[0, 6], [6, 3], [9, 2]]; // first column and number of answers: domain, size, risk
const COLUMNS = 11;
const EPOCHS = 15;
const RATE = 0.15;
const DECAY = 3e-4;

// Words that belong together. A group is learned as one, so a word the data never shows still counts. "=" ends a whole word, the rest are starts.
const GROUPS = {
  deep: `
    deadloc livelock race= races= racing= leak= leaks leaking= intermi sporadi randoml random= zufälli aleator aléatoi segfaul desync corrupt nondete heisenb flaky= starvat concurr crashes= freezes= hangs=`,
  core: `
    compile interpr engine= engines= archite distrib replica consens algorit pathfin netcode schedul rollbac sharding= solver= parser= physics= physik= multipl protoco crdt= kernel= tokeniz bytecod`,
  craft: `
    animate= animier anima= anime= sculpt rig= render= renders= texture= retextu retopo model= modelli`,
  model: `
    3d mesh= meshes= model= models= modell= modelle= modelo modèle blender blend= retopo topolog uv= uvs= textur materia shader fragment= vertex pbr normals= lod lods tris=
    poly= polys= lowpoly polygon fbx glb gltf sculpt rig rigs= rigged rigging skelet armatur bone= bones= ik= render= rendert rendere renderi renders= raytrac raymarc lightin
    beleuch skybox bloom hdri threejs three.j webgl unreal cycles= eevee turntab bake bakes= water= wasser= terrain hologra refract volumet subsurf geometr voxel chair=
    table3d statue vehicle= car= cars= house= houses= castle= tree= trees= rock= rocks= sword= dragon robot character= charakt persona personn creatur critter mascot= hair=
    haare cloth= fabric metalli rust= wood= stone= brick= tileabl decimat extrude bevel subdivi boolean= collider= hitch= curve= curves= displac ambient occlusi shadow=
    shadows= schatte ombre sombra reflect reflex spiegel licht= light= lights= lamp= lamps= substan quixel maya= zbrush houdini godrays viewpor octane usd= usdz= splat
    pointcl photogr babylon= r3f= wgsl glsl hlsl shaderg material= materials= matéria textura décor decorat prop= props= diorama landsca landsch paisaje paysage mountai berg=
    forest= wald= bosque forêt jungle city= stadt= ciudad ville= dungeon= village dorf= ship= schiff spacesh raumsch planet planets= galaxy asteroi muscle face= gesicht cara=
    blendsh morph= shape= topology=`,
  anim: `
    anim animat animier animaci keyfram walk= laufani idle= cutscen zwische cinemat ragdoll pose= poses= tween easing camera kamera cámara caméra shot= shots= wobble recoil
    sway mocap lipsync locomot gait cloth= flythro flyover orbit animate= animated= animati animations= bewegung= swing= swings= breathe breathi breath= blink= blinks=
    bounce= bounces= bouncy squash stretch= anticip oversho secondary= spring= springs= flap= flappin wings= tail= tails= gallop trot= waddle tumble= limp= sneak= dance=
    dances= tanz emote= emotes= gesture facial viseme footste fight= choreog dolly= pan= zoom= zooms= intro= outro= trailer teaser scene= scenes= szene escena scène storybo
    timeline= loop= loops= looping= flight= camera= cinema fps= inbetwe graph= mixamo retarge root= motion= mograph kinetic spin= spins= spinnin rotat dreh= gira= tourne`,
  vfx: `
    vfx fx= particl partike partícu particu emitter trail trails= beam beams= aura auras= explosi explod explode smoke rauch= humo fumée fire= feuer fuego flame= flames=
    spark sparks= funken lightning= blitz glow= fog= nebel= rain= regen= snow= schnee= dust= slash= muzzle shockwa splash effect= effects= effekt efecto effet meteor nova=
    portal= sparkle confett ember shards implode firewor feuerwe shatter= shatters= debris dissolv disinte electri thunder donner= trueno tonnerr rayo= éclair bolt= magic=
    magisch magia= magie spell= spells= zauber hechizo sort= heal= heilung curació aura= chispas étincel chispa ember= embers= ash= lava= steam= dampf= vapor= bubble=
    bubbles= blase= laser laserbe plasma energy= swirl vortex wirbel ripple ripples= wave3d waterfa wasserf cascada shimmer glitter= glitzer dissol sandsto blizzar sturm=
    storm= tornado rainbow aurora streak streaks= impact= impacts= blood= blut= sangre gore= hit= flash= niagara pyro= trail= glowing leucht brilla scorch frost= ice= eis=
    hielo= poison= gift= holy= dark= volumet`,
  ui: `
    ui= uis= ux= gui= hud= hud menu menü menú screen= screens= page= pages= seite= seiten= panel panels button knopf knöpfe botón bouton modal dialog= dialogs= popup dropdow
    tooltip sidebar navbar navigat tab= tabs= layout css= tailwin style= styles= styling restyle respons form= forms= formula dashboa chart= charts= table= tables= tabelle
    card= cards= grid= icon= icons= font= fonts= theme= themes= dark= header= footer= banner toast= carouse widget landing window= windows= fenster ventana fenêtre view=
    views= slider toggle checkbo wizard= kanban bildsch oberflä ansicht pantall página écran scroll swipe draggab drag= hover= mockup figma fronten mobile= desktop= homepag
    startse website webseit storefr onboard pricing breadcr accordi skeleton= stepper searchb filter= filters= hero= padding margin= leaderb scorebo settings= einstel avatar
    tile= tiles= layout= navigation= burger= hamburger= nav= topbar toolbar statusb badge= badges= chip= chips= avatar= avatars= spacing alignme align= aligned ausrich
    rounded= corner= corners= ecken border= borders= rahmen shadow2 gradien typogra headline= subtitl caption= label= labels= placeho input= inputs= textfie textbox feld=
    campo= champ= select= picker datepic colorpi calendar= autocom combobo palette= empty= tour= walkthr splash= login= signin signup= register= registr inscrip connexion=
    anmelde profile= profil perfil account= konto= billing= checkout= cart= warenko carrito panier shop= laden= tienda= boutique= store= gallery galerie galería lightbo
    masonry timelin kpi= widget= widgets= sparkli heatmap map= maps= karte= tooltip= hint= breakpo viewport= tablet phone= phones= handy= móvil teléfon télépho ios= android=
    react= vue= svelte angular flutter swiftui jetpack bootstr shadcn chakra materia figma= wirefra prototy usabili accessi a11y aria= contras kontras keyboar focus= darkmod
    lightmo menüs optione ajustes réglage paramèt overlay= sidepan drawer= sheet= stepper= paginat infinite= list= liste= lista= feed= post= posts= comment chat= message=
    messages= notific bell= inbox= status= progres ladebal barra= barre= healthb minimap crossha namepla keybind tastenb buchung reserva testimo cta= mode=`,
  game: `
    game= games= spiel spiele juego jeu player= players= spieler jugador joueur enemy enemies gegner enemigo ennemi boss bosses mob= mobs= npc npcs weapon weapons waffe arma
    armes sword schwert espada épée gun= guns= bow= damage schaden daño dégâts health= combat kampf combate ability abiliti fähigke habilid jump sprung springe salto saut
    dash= sprint= crouch climb kletter cooldow abkling invento inventa loot quest quests= level= levels= wave= waves= welle spawn respawn craft craftin pet= pets= coin coins
    münze gold= xp= skill= skills= combo parry dodge block= stamina ausdaue minigam round= rounds= runde checkpo score= punkte tower= towers= trap= traps= matchma powerup
    vehicle grapple swim fly= stealth hitbox knockba shield= ammo reload= aim= bullet project difficu lobby race= racing puzzle= mechani mecánic mécaniq tycoon obby double=
    wall= ai= ki= patrol farming fishing trading perk prestig rebirth gamepla spielme mechanics= puzzle puzzles= rätsel rompeca énigme platfor jumpnru rogueli rpg= fps-gam
    shooter moba= rts= deckbui card= chess= schach ajedrez échecs tetris= snake= pong= breakou farm= farm bauernh granja ferme= fish= angeln= angel pesca= pêche hunger=
    thirst durst= surviva überleb supervi survie craft= build-m mining mine= mines= ore= gather harvest ernte= ability= capacit skilltr talent mana= energy= buff= buffs=
    debuff burn= bleed= stun= freeze= slow-ef crit= critical= dps= hp= leben= vida= vie= heal= respawn= checkpoint= wallrun walljum glide= gleit planear planer slide= slides=
    roll= ledge grab= hook= jetpack telepor hover= mount= mounts= reiten montar horse= pferd caballo cheval auto= boat= boot= compani begleit followe mascota haustie aggro
    melee ranged= archer turret turrets= geschüt torreta tourell turm= torre= tour= minion horde= difficulty= schwier dificul easy= hard-mo endless= highsco achieve erfolge
    logros succès daily= täglich reward= rewards= belohnu recompe récompe chest= chests= truhe cofre coffre key= keys= door= doors= tür= türen puerta porte= lever= pressur
    switch- npc= merchan händler comerci marchan shopkee dialogue= dialog- branchi faction reputat clan= guild= gilde gremio guilde party= team= teams= pvp= pve= coop= co-op=
    koop bot= opponen opponents= gegner= adversa rival= turn= turns= turn-ba dice= würfel dado= board= grid-ba stealth= vision= sight= noise= sneak= hide-se random-
    procedural= spawner physics momentu gravity schwerk graveda gravité traject flugbah ballist recoil= magazin munitio munició weather day-nig tag-nac season= vehicle=
    steerin lenk drift= nitro= lap= laps= track= mode2 character=`,
  bug: `
    crash absturz stürzt leak race= deadloc random zufälli sometimes= manchma parfois veces occasio gelegen intermi sporadi flaky memory= speiche slow= slower langsam lag=
    lags= laggy freez friert hang= hangs= hängt desync corrupt bottlen profil perf= perform latency latenz ursache cause= causa investi untersu diagnos debug weird= strange=
    duplica twice= doppelt inconsi stale timeout stutter spike oom reprodu nobody ever= until= since= after= under= load= dies= disappe verschw vanish wrong= underne track=
    figure= find= finden buggy fehler= fehlern error= errors= erreur errores fallo= fallos= falla= bugs= bug= broken= kaputt roto= cassé fails= failing= failed= fail= scheite
    excepti stacktr segfaul segv= panic= nan= undefined= null= nullpoi hydrati blank= white= black= stuck= stück hängen klemmt atascad colgado bloqué bloquea plante= freeze=
    freezes= einfrie congela gèle ruckel tirones saccade drop= drops= jitter jitters= zittert tiembla teleports= rubberb twice doublon missing= fehlt= fehlen falta= faltan
    manque lost= verlore perdido perdu gone= vanishes= desapar dispara falsch= falsche incorre mal= faux= mismatc drift= drifts= grows= growing= climbs= wächst crece augment
    leaks= leaking= undicht fuga= fuite rss= heap= gc= cpu= 100%= deadlocks= liveloc starvat blocked= race nondete heisen unexpla unknown= mysteri mystery= reason= grund=
    razón raison why= warum= weshalb investigate= dig= debug= trace= bisect regress regression= randomly= randoml zufäll aleator aléatoi occasionally= ab-und- once= idea=
    clue= ahnung= idea-wh suddenly= plötzli repente soudain again= weekly= product prod= customers= complai users-r exploit cheater duping= dupe= dupes= dupliz`,
  arch: `
    archite arquite design= entwirf entwerf scal skalier shard concurr distrib consist synchro sync= replica algorit solver compile interpr parser= engine= framewo decoupl
    entkopp monolit microse service= services= event= events= cache caching queue= queues= multipl netcode rollbac server= authori offline= conflic crdt schema transac
    idempot lock= locks= pathfin procedu optimi rework refacto umbau system= systems= through tenant plugin= pipelin architecture= structure= struktu estruct strategy=
    strateg blueprint= entwurf konzept concept= plan= plane= planea evaluate= tradeof trade-o tradeoffs= decide= entsche multi= multite tenant= tenants= multi-r region=
    regions= failove redunda availab hochver disaste eventual= eventua exactly at-leas backpre ratelim kafka rabbitm nats= grpc= protobu redis= memcach cdn= loadbal balance
    kuberne k8s= terrafo orchest saga= cqrs= event-s outbox domain- hexagon layer= layers= schicht capas= couches= boundar boundaries= coupling= coupled= circula circle=
    circles= zirkul cyclic depende untangl entwirr spaghet god= legacy rewrite= rewrite umschre reescri réécri ecs= entity- state-m statema zustand automat dsl= tokeniz lexer
    ast= bytecod vm= jit= garbage= allocat schedul scheduling= threadi threads= thread= threadp async= paralle paralel parallè concurrency= mutex semapho lockfre atomic=
    simd= gpu= vectori index= indexes= indexing= query-p complex heurist optimal optimiz optimie optimis dijkstr a*= astar navmesh quadtre octree bvh= spatial= hashing= hash=
    trie= btree graph= topolog knapsac simplex bin-pac packing= dynamic= backtra constra sudoku minimax alphabe monte= mcts= genetic= neural compres komprim encoding= crdt=
    merge-a diff-al patch-b lockste predict interpo reconci replication= lag-com antiche anti-ch sandbox= hot-rel mod= modding extensi`,
  mech: `
    rename umbenen renombr renomm test= tests= teste unit= units= spec= specs= doc= docs= document= documen dokumen jsdoc docstri comment komment comenta type= types= typed=
    typing typings annotat typanno hints= lint eslint prettie format formati import imports= license licence lizenz migrate migration= migrier convert konvert umstell umwande
    port= jest vitest mocha pytest typescr python= javascr readme changel transla überset traduc tradui boilerp replace= ersetz swap= depreca logging logger snake_c camelca
    tabs= spaces= whitesp story= stories= storybo testfäl testing= testsui test-su coverag abdecku cobertu couvert integra e2e= snapshot= snapshots= fixture fixtures= mock=
    mocks= vitest= cypress playwri rspec= junit xunit phpunit unittes testez javadoc doxygen tsdoc rustdoc phpdoc sphinx header- headers= readmes= todo-co prefix= suffix=
    rename= renames= renamed= renomme casing= pascalc kebab snake= reforma formatting= indenta einrück unused= ungenut dead= linter linting= biome= ruff= black-f flake pylint
    rubocop styleli codemod codemods= find-an replace ersetze reempla remplac switch- upgrade= bump= convert= converts= convier portier migrar migrer migrate= moment= dayjs=
    lodash axios= fetch= commonj esm= require= hooks= class-c typescript= strict= any= mypy= pydanti zod= schema- annotations= annotate= stub= stubs= getter= setter= constan
    constants= konstan magic-n hardcoded= hardcod strings= i18n= l10n= localiz locale= traducc traduct alt= changelogs= license= copyrig boiler repetit console print= prints=
    logger= batch= bulk= extension= extensions= file-by`,
  office: `
    email emails mail= mails= calenda kalende meeting git= commit commits push= pull= branch merge rebase endpoin api= webhook csv= pdf= excel spreads invoice rechnun factura
    facture summary summar zusamme resumen résum letter= essay article present explain erklär explica expliqu cron docker= backup slack= notific report= reports= notes=
    notizen upload downloa install recipe recipes= text= custome customers= kunden stripe audit= log= user= users= nutzer admin= search= import= export= account subscri
    feature= flag= database= db= postgre sql= rate= config homewor hausauf deberes devoirs exam= prüfung examen klausur school= schule= escuela école univers vorlesu thesis
    bachelo lecture chapter kapitel capítul chapitr book= buch= libro= livre= study= lern= quiz= flashca biology chemist physics history= math= mathe= grammar= grammat
    proofre korrekt corrige recipe= rezept receta recette cook= kochen dinner lunch= grocery einkauf shopping= travel= trip= reise viaje voyage hotel flight= wedding hochzei
    boda= mariage birthda geburts cumplea anniver gift= geschen regalo cadeau landlor vermiet rent= miete tax= steuer impuest impôt insuran versich job= bewerbu lebensl cv=
    resume= cover-l intervi salary gehalt boss-ma kündigu cancel= complai beschwe queja plainte apology entschu invite einladu invitac invitat reminde erinner agenda=
    schedule= termin= termine= cita= rendez- speech= rede= discurs discour poem gedicht poema poème song= lied= story= geschic historia= tweet linkedi blog= blogpos artikel
    artícul newslet press= description= descriptions= beschre descrip slide-d slides- powerpo pptx docx xlsx= excel= sheet-f tabelle word= notion= obsidia jira= ticket=
    tickets= issue= issues= standup sprint- roadmap budget= invoices= quote= angebot contrac vertrag contrat gdpr= dsgvo privacy datensc terms= legal= research= recherc
    investiga= competi market= marketi seo= analyti statist stats= numbers= sales= umsatz ventas= ventes= leads= crm= hubspot salesfo endpoint= rest= graphql crud= backend
    server- controller= middlew validation= validate= validie cron= cronjob schedul worker= background= job-que webhooks= integration= integra integri integra= intègre oauth=
    sso= jwt= token= tokens= session= sessions= cookie= cookies= role= roles= rollen permiss permissions= berecht permiso smtp= sendgri mailgun twilio sms= push-no s3= bucket
    upload= uploads= thumbnail= resize= csv-exp exports= exporta exporti importi importa pagina= pagination= sorting= sort= deploy deploym deploys= ci= pipeline= github=
    gitlab actions= dockerf docker- nginx= ssl= tls= certifi domain- dns= vps= env= environ variabl install= instala setup= config= configu konfigu script= skript= cli=
    command bash= powersh cronjobs= scrape scraper crawler discord= telegra whatsap bot-com seed= seeds= backups= restore= audit-l bericht informe rapport review= überprü
    revisa revise relis`,
  all: `
    all= every= each= entire whole= alle= allen= alles= jede jeder jeden jedes jedem sämtlic ganze= ganzen= gesamte todos= todas= todo= cada= tous= toutes= toute= chaque=
    everywh überall across= through both=`,
  unit: `
    files= modules= components= pages= screens= endpoints= routes= handlers= controllers= services= packages= classes= functions= queries= hooks= models= commands= scripts=
    views= tables= levels= items= weapons= enemies= characters= npcs= abilities= maps= rooms= tests= dialogs= forms= buttons= dateien= module= seiten= klassen= funktionen=
    skripte= komponenten= archivos= módulos= fichiers= animations= effects= assets= places= spots= repo= codebase= project= projekt= proyecto= projet= app= files2 folder=
    folders= ordner= carpeta dossier repos= service= tenants= apps= websites= templates= emails= letters= entities= columns= spalten documents= dokumen reports= images=
    bilder= imágene icons= sounds= songs= videos= clips= meshes= props= buildings= gebäude edifici vehicles= fahrzeu vehícul creatures= monster= monsters= monstru monstre
    bosses= pets= quests= spells= skills= cards= karten= cartas= cartes= stages= worlds= welten mundos mondes biomes= zones= zonen= zonas= arenas= arenen menus= menüs menús=
    dialoge= popups= windows= fenster= panels= widgets= pantall écrans bildsch rutas= resolvers= reducers= stores= migrations= jobs= workflows= snippets=`,
  tiny: `
    bit= slightl little= color= colour= farbe= bigger= smaller= typo= typos= tippfeh px= center= centere zentrie darker= lighter= brighter= etwas= kleiner= größer= bisschen=
    left= right= nudge bump= label= value= instead= shorter= longer= faster= louder= quieter= percent quick= just= only= one= line= swap= hide= wider= un= poco= peu= plus=
    tiny= winzig small= klein= pequeño petit slight= minimal bissl tick= notch= hair-bi half= halb= double= doppelt= triple= 1px= 2px= dunkler heller taller= breiter= narrowe
    thinner thicker schmale dünner dicker höher niedrig lower= raise= reduce= increase= decrease= erhöh verring reduz sube= baja= augmente= réduis baisse= monte= change=
    ändere ändern cambia= cambiar change- mets= pon= setz= setze= stell= stelle= turn= off= on= from= von= auf= to= remove= entfern quita= enlève enable= disable= aktivie
    deaktiv toggle- red= blue= green= rot= blau= grün= gelb= yellow= rojo= azul= verde= rouge= bleu= vert= orange= purple= lila= pink= rosa= grey= gray= grau= gris= opacity
    transpa font-si bold= fett= spellin misspel schreib errata= faute= comma= komma= word-ch reword umformu reformu version= number= zahl= número= timeout= limit=`,
  build: `
    build= baue= bau= make= mach= create= erstell crea= crear créer impleme add= füge= hinzufü añade= ajoute redo= rework= rebuild= remake= redesign= design= need= brauche
    want= haz= fais= write= schreib set= new= neue= neuen= neues= proper properly= full= complete= overhau entwick desarro dévelop impléme umsetze baut= bauen= gestalt diseña
    diseñar conçois concevo refais refaire rehaz rehacer überarb neu= from-sc scratch= grundau ganz= entire= komplet completo= complet= ausführ including= inklusi incluy
    with= mit= con= avec= where= that= support= system= systems= sistema système feature= features= funktion= mode= flow= editor= builder= generator= tool= mini= prototype=
    mvp= version= make-me hacer= faire= crée= créer= mach-mi we= wir= necesit queremo besoin brauch= gebrauc should= sollen= soll= sollte= debe= deben= doit= doivent= each=
    own= eigene eigenen propio propre`,
  ask: `
    what= whats= why= how= who= which= when= where= is= are= does= did= can= should= was= warum= wie= wieso= wo= wer= qué= cómo= por= pourquoi= comment= quel= explain erklär
    tell= show= list= check= run= start= open= review= danke thanks= ok= yes= wofür wozu untersc differe differ= diferen différe between= meaning bedeute signifi better=
    besser= mejor= mieux= recomme empfieh recomie should- worth= lohnt ist= sind= hat= haben= kann= kannst= könn= puedes= puede= peux= peut= est-ce combien cuánto wieviel
    cuándo quand= dónde où= donde wohin woher whos= hows= wheres= isnt= thx= merci= gracias= cool= nice= perfect= perfekt great= super= klar= sure= weiter= continue= stop=
    wait= undo= revert= again?= curious quick= question= frage= pregunta= short=`,
  num: `
    ten= eleven= twelve= fifteen= twenty= thirty= forty= fifty= sixty= hundred= hundreds= dozen= dozens= loads= tons= zehn= zwölf= zwanzig= dreißig= vierzig= fünfzig=
    hundert= diez= doce= veinte= dix= douze= vingt= cinquantaine= dutzend docena douzain hundert cientos centain score= several= mehrere varios plusieu many= viele= muchos
    beaucou thousan tausend mil= mille=`,
  danger: `
    delete= deletes= deleted= lösch elimina= borra= borrar supprim drop= drops= truncat wipe= wipes= purge= overwri übersch sobresc écras reset= production= prod= produkt
    producc live= deploy deploys= release= migration= migrations= migrier migrate= passwor passwör contras mot-de- auth= login= credent secret secrets= token= tokens= apikey
    api-key encrypt verschl cifra= payment payments= zahlung pago= pagos= paiemen stripe= paypal refund rückers reembol charge= charges= checkout= billing= purchas purchases=
    kauf= käufe money= geld= dinero argent robux= gems= permiss rls= firewal vault= keys= root-ac sudo= force-p force= irrever backup= backups= datasto savedat saves= speiche
    custome personal= gdpr= oauth= session= hash= hashed 2fa= mfa=`,
};
const LISTS = Object.values(GROUPS).map((words) => words.trim().replace(/\s+/g, ' '));
const ROWS = SLOTS + LISTS.length;
const groups = groupMap(LISTS);

const random = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// Text around a request that asks for nothing: pasted notes must not look like work.
const NOTES = `
The meeting moved to Monday and the notes are short.
We had a long call about the players, the shop and the prices.
This version has been live since spring.
The designer sent colors and a picture of the menu.
A few people wrote that they like the new boss.
The server is in Paris and has 8 cores.
Below are my notes from the call.
We had another layout last year and nobody liked it.
A full build takes four minutes here.
The game has 25 levels today.
Anna wrote the combat code two years ago.
The models and animations were bought in a pack.
The team was happy with the last sprint.
Each page has a header and a footer.
Player data is saved every five minutes.
This is ordinary text from a document.
The tests live next to the code.
People pay by card.
The project started as a school exercise.
There was a bug in march but it is gone.
The walk animation already works.
The shader looks great now.
The database has 12 tables and about 40000 rows.
We use react on the front and node on the back.
My laptop is old, so everything takes a while.
The customer is a small bakery with three shops.
I am still learning, so keep that in mind.
The old forum had a thread about this.
The architecture has not changed since the first release.
Here is some background first.
The camera sits behind the player.
The icons are from a free set.
Das Projekt läuft seit zwei Jahren.
Die Seite hat drei Bereiche und ein Menü.
Der Server steht in Berlin.
Wir hatten gestern ein langes Gespräch darüber.
El juego tiene diez niveles.
Le site existe depuis trois ans.
The release went fine and nobody complained.
The particles come from the asset store.
Most of our users are on phones.
The dungeon has five rooms and a boss.
The backend is written in go.
The inventory holds twenty items.
We looked at two other tools before this one.
`.trim().split('\n');
const notes = (rnd, size) => {
  let s = '';
  while (s.length < size) s += `${NOTES[Math.floor(rnd() * NOTES.length)]} `;
  return s;
};

// Short messages, put together from a verb and a thing. The collected ones are mostly long, and without these the model
// takes every short message for a small one. "build a compiler" is work, "rename the compiler" is not.
const list = (text) => text.trim().split(/\s*\|\s*/);
const MAKE = list('build|make|create|add|implement|write|design|i need|we need|need|can you make|please build|generate|make me|develop|i want|lets build');
const REWORK = list('redo|rework|improve|fix|redesign|rebuild|replace');
const THINGS = {
  '3d': [
    list('a 3d model of a lantern|a 3d model of a boat|a walk cycle for the guard|an idle animation for the wolf|a run animation|a toon shader|a glass shader|a lava shader|an explosion effect|a big explosion|a barrel that explodes into pieces|a smoke cloud with embers|a magic aura with particles|a low poly forest|a cutscene for the intro|smoke and dust effects|a rigged robot|a muzzle flash|a portal vfx|a sword trail with sparks|a blender scene of a kitchen|a flying animation for the bird|rain and lightning effects|a dissolve effect for dead enemies|a fireball effect'),
    list('the walk cycle|the run animation|the explosion|the water shader|the attack animation|the ragdoll|the intro cutscene|the fire effect|the 3d logo|the death animation|the lighting in the 3d scene|the character rig'),
  ],
  hard: [
    list('a rigid body solver|a compiler for our script language|a grammar for a tiny filter language|an interpreter|a distributed lock service|a replicated message log|a path finding algorithm|a scheduling algorithm|an event sourcing system|the netcode for multiplayer|a plugin architecture|the architecture for the new sync service|a constraint solver|a storage engine|rollback netcode|a thread safe cache|a system architecture for the marketplace|a load balancer|a consensus protocol|a sharding concept for the database'),
    list('the architecture|the concurrency model|the locking in the worker pool|the caching layer|the core algorithm|the scheduler|the sync engine|the performance of the renderer|the whole backend|the event system'),
  ],
  ui: [
    list('a settings menu|an inventory screen|a dashboard with charts|a shop ui|a main menu|a hud with health and mana bars|a landing page|a chat window|a calendar view|a kanban board|a multi step form|a profile page with tabs|a sidebar with search|a notification center|a color picker'),
    list('the settings menu|the shop ui|the main menu|the dashboard layout|the navigation|the onboarding screens|the pricing page|the hud'),
  ],
  gameplay: [
    list('a double jump with a cooldown|a quest system|a boss fight with phases|an inventory system|a combo system|enemy ai that patrols|a crafting system|wall running|a loot system|a wave spawner|a pet system|a stamina system|a grappling hook|a skill tree|a trading system'),
    list('the combat|the boss fight|the enemy ai|the movement system|the loot system|the quest system|the jump mechanics'),
  ],
  other: [
    list('a csv export|a webhook endpoint|a cron job for backups|a discord bot|a search api|an email reminder|an ini reader|a log splitter|a spelling checker|a markdown converter|input validation for the signup api|a small cli|an import for contacts|a report of last month'),
    list('the export|the import script|the search api|the log splitter|the email template|the backup script|the config loader'),
  ],
};
const DIRECT = [
  ['3d', 'animate|rig|sculpt|render|texture|model', 'the gate|the gryphon|a robot|the boss|the spaceship|my character|a horse|the lamp|the whole kitchen|a tiny fox|the elevator|the treasure chest'],
  ['3d', 'animate|model|render|build a 3d version of|fix the animation of|fix the walk animation of|write a shader for|make a rig for', 'the bridge|a gryphon|the enemies|the wolf boss|the tree|the car|the player|the water|the intro'],
  ['hard', 'fix|find|debug|track down|look into|solve|investigate', 'the deadlock in the scheduler|the memory leak|the race condition between the two writers|the random crash|the random freeze after an hour|the desync between client and server|the intermittent timeout|the data race in the cache|the segfault|the bug that only happens under load|a race condition|the race between two saves|the deadlock|two threads writing at once|why both jobs block each other'],
  ['hard', 'the app|the server|the game|the worker|the build', 'crashes randomly|hangs under load|freezes at random, find out why|keeps eating memory|randomly loses connections, fix it|gets slower every hour|sometimes dies and nobody knows why'],
  ['hard', 'rewrite|port|rebuild|restructure', 'the server in rust|the whole engine|the entire app from angular to svelte|the backend in python|the whole codebase into clean modules|the engine from scratch'],
];
const EDITS = list('rename|fix the typo in|change the color of|hide|remove|move|update the title of|update the text on|add a comment to|add a link to|add a tooltip to|reword the label of|delete the comment in|fix the link to|make a bit smaller:|change the name of|quick fix for the label on|create a folder for|make a commit with|add a note about|add a line about|swap the icon of|set the speed to 3 on|please rename|remove the comment about|fix the spelling in|change the file name of');
const ASKED = list('what is|how does this work:|where is|explain|who wrote|why do we have|do we need|is there|show me|open|thanks for|looks great,|how far is|what do you think of|run');
const WRITTEN = [
  ['mechanical', 'substantial', list('write tests for|add unit tests for|write the docs for|add tests for|document')],
  ['other', 'substantial', list('write a readme for|write a mail about|write a blog post about|make a list of ideas for|review|write a summary of')],
];
const UNITS = list('modules|scripts|handlers|services|models|files|controllers|endpoints|classes|repositories|packages|components|hooks|sql queries|python files|functions in core|pages');
const FOLDERS = ['', '', '', '', ' in source', ' in packages/api', ' in the project', ' in lib/'];
const REPEATED = {
  many: list('cover with tests:|write usage notes for|write docstrings for|add docs to|add specs to|move to the new version:|upgrade to the new client:|give type annotations to|docstrings for|add type hints to|types for|document|add logging to|validate the arguments in|translate the comments in|add a license header to|write unit tests for|unit tests for|add error handling to|replace axios with fetch in|convert to typescript:|port to the new api:|migrate to the new logger:|write specs and mocks for|schreibe doku für|ajoute des commentaires à'),
  once: list('list|count|execute the tests for|show me|check the size of|search|rename getItem to loadItem in|rename foo to bar across|format|run the linter on|open|sort the imports in|are there tests for|how many lines are in|update the version of|find the word foo in|do we have docs for|is there a test for|check'),
  part: list('write a script that measures|make a view that lines up|write a helper that opens|create a command that prints|add a button that exports|write a tool to compress|make a cron job that archives'),
  one: list('explain each step of this class in comments|type all methods of the user model|describe every method in cart.js|cut this long file into a few smaller ones|make the red specs green|cover all branches of parseDate|turn the 3 bash helpers into python'),
  report: list('need ages to load|were finished yesterday|came out red|look off to me, any idea|use the new version, right?|moved to another repo|have no owner, is that bad|make the log explode'),
  look: list('redesign|restyle|add a dark mode to|make responsive:|rework the layout of|add a skeleton view to|add a search field to'),
  views: list('every screen|all pages|all 14 screens|each menu|every page of the app|all dialogs|every view'),
  move: list('animate|make a new model for|add an idle animation to|add particles to|retexture'),
  cast: list('every guard|all 20 monsters|each weapon|every npc|all characters'),
};
const PLACES = ['', '', ' in the sign-in code', ' in the shop screen', ' in load()', ' in the upload queue', ' in the enemy code', ' in the sidebar component', ' in render()', ' in the connection pool', ' in send()', ' in the job runner', ' in the modal', ' when two users save'];
// Answers to what the assistant said: they name no work of their own.
const FOLLOW_UPS = list('do it|implement that|build it like that|go ahead and add it|apply the fix|apply your suggestion|make the change|yes add that|ok do the second one|continue with the next step|create it|fix it|put in what was missing and go on|write it|use your suggestion|try another way');
const bare = (thing) => thing.replace(/^(?:an?|the) /, 'the ').replace(/^(?!the )/, 'the ');
/** Made-up short messages with their labels. */
function phrases(rnd, count) {
  const pick = (from) => from[Math.floor(rnd() * from.length)];
  const row = (text, domain, size) => ({ text, domain, size, risky: false });
  const topic = () => pick(Object.keys(THINGS));
  const each = () => {
    const unit = pick(UNITS);
    const one = unit.replace(/ies\b/, 'y').replace(/(class)es\b/, '$1').replace(/s\b/, '');
    const n = 10 + Math.floor(rnd() * 80);
    return pick(['every ' + one, 'each ' + one, 'all ' + unit, 'all ' + n + ' ' + unit, 'the ' + n + ' ' + unit, n + ' ' + unit, 'all our ' + unit]) + (/ in /.test(unit) ? '' : pick(FOLDERS));
  };
  const direct = () => {
    const [domain, verbs, things] = pick(DIRECT);
    return row(pick(list(verbs)) + ' ' + pick(list(things)) + (/^fix/.test(verbs) ? pick(PLACES) : ''), domain, 'substantial');
  };
  const make = () => {
    const d = topic();
    return row(pick(MAKE) + ' ' + pick(THINGS[d][0]), d, 'substantial');
  };
  const edit = () => {
    const d = topic();
    return row(pick(EDITS) + ' ' + bare(pick(pick(THINGS[d]))), d, 'small');
  };
  const kinds = [
    direct,
    direct,
    direct,
    direct,
    make,
    make,
    edit,
    edit,
    () => {
      const d = topic();
      return row(pick(REWORK) + ' ' + pick(THINGS[d][1]), d, d === 'other' ? 'small' : 'substantial');
    },
    () => row(pick(ASKED) + ' ' + bare(pick(pick(THINGS[topic()]))), 'other', 'small'),
    () => {
      const [d, size, verbs] = pick(WRITTEN);
      return row(pick(verbs) + ' ' + bare(pick(THINGS[topic()][0])), d, size);
    },
    () => row(pick(REPEATED.many) + ' ' + each(), 'mechanical', 'many'),
    () => row(pick(REPEATED.many) + ' ' + each(), 'mechanical', 'many'),
    () => row(pick(REPEATED.many) + ' ' + each(), 'mechanical', 'many'),
    () => row(pick(REPEATED.once) + ' ' + each(), 'other', 'small'),
    () => row(pick(REPEATED.part) + ' ' + each(), 'other', 'substantial'),
    () => (rnd() < 0.5 ? row(pick(REPEATED.one), 'mechanical', 'substantial') : row(pick(['tests for ', 'types in ', 'comments in ', 'docs for ', '']) + each() + ' ' + pick(REPEATED.report), 'other', 'small')),
    () => (rnd() < 0.6 ? row(pick(REPEATED.look) + ' ' + pick(REPEATED.views), 'ui', 'many') : row(pick(REPEATED.move) + ' ' + pick(REPEATED.cast), '3d', 'many')),
    () => row(pick(['', '', 'ok ', 'now ', 'please ']) + pick(FOLLOW_UPS), 'other', 'small'),
  ];
  return Array.from({ length: count }, () => pick(kinds)());
}

const load = (file) => fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
/** The first of two rows with the same text wins; a third is one of the three files the rows came in, and later rows are dealt out. */
function rows() {
  const seen = new Set();
  return load(path.join(here, 'router-data.jsonl')).map((r, i) => ({ ...r, third: i < 2100 ? Math.floor(i / 700) : i % 3 })).filter((r) => {
    const key = r.text.toLowerCase().trim();
    return !seen.has(key) && seen.add(key);
  });
}

function slotsOf(text, request) {
  const list = sentences(request(text), groups);
  const form = shape(list);
  return { slots: [...list.flatMap((s) => s.slots), ...form], n: list.reduce((n, s) => n + s.length, form.length) };
}
const answers = (r) => [DOMAINS.indexOf(r.domain), SIZES.indexOf(r.size), Number(r.risky)];

/** Two requests in one message: the larger one decides, or the harder one of two that are the same size. */
const HARDER = { '3d': 3, hard: 3, ui: 2, gameplay: 2, mechanical: 1, other: 0 };
function joined(a, b, link) {
  const [x, y] = [a, b].map((r) => SIZES.indexOf(r.size));
  const main = x > 0 !== y > 0 ? (x > 0 ? a : b) : HARDER[b.domain] > HARDER[a.domain] ? b : a;
  return { text: a.text.replace(/[\s.]+$/, '') + link + b.text, domain: main.domain, size: SIZES[Math.max(x, y)], risky: a.risky || b.risky };
}
const LINKS = ['. ', '\n', ', also ', ' and then ', '. Also ', ' and ', '; '];
function pairs(data, count, seed) {
  const rnd = random(seed);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const out = [];
  while (out.length < count) {
    const [a, b] = [pick(data), pick(data)];
    if (a !== b && a.text.length + b.text.length <= 500) out.push(joined(a, b, pick(LINKS)));
  }
  return out;
}

function softmax(z, from, count) {
  let max = -Infinity;
  for (let k = 0; k < count; k++) max = Math.max(max, z[from + k]);
  const e = Array.from({ length: count }, (_, k) => Math.exp(z[from + k] - max));
  const sum = e.reduce((a, b) => a + b);
  return e.map((v) => v / sum);
}

/** The mean of five runs: one alone depends too much on the order of the examples. */
function fit(data, request) {
  const runs = [4711, 815, 42, 2026, 99].map((seed) => fitOnce(data, request, seed));
  const mean = (key) => runs[0][key].map((_, i) => runs.reduce((n, r) => n + r[key][i], 0) / runs.length);
  return { w: mean('w'), bias: mean('bias') };
}

/** Logistic regression, one step per example with a rate per weight (Adagrad). */
function fitOnce(data, request, seed) {
  const rnd = random(seed);
  const examples = data.map((r) => ({ ...slotsOf(r.text, request), y: answers(r), share: 1 }));
  for (const r of pairs(data, 800, 17)) examples.push({ ...slotsOf(r.text, request), y: answers(r), share: 0.5 });
  const short = phrases(rnd, 1600);
  for (const r of [...short, ...pairs(short, 500, 23)]) examples.push({ ...slotsOf(r.text, request), y: answers(r), share: 1 });
  for (let i = 0; i < 400; i++) {
    const r = data[Math.floor(rnd() * data.length)];
    examples.push({ ...slotsOf(notes(rnd, rnd() * 300) + r.text + '. ' + notes(rnd, rnd() * 300), request), y: answers(r), share: 0.5 });
  }
  const size = ROWS * COLUMNS;
  const w = new Float64Array(size);
  const seen = new Float64Array(size).fill(0.01);
  const bias = new Float64Array(COLUMNS);
  const order = examples.map((_, i) => i);
  for (let epoch = 0; epoch < EPOCHS; epoch++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (const i of order) {
      const { slots, n, y, share } = examples[i];
      const v = 1 / Math.sqrt(n);
      const z = new Float64Array(COLUMNS);
      for (const s of slots) for (let k = 0; k < COLUMNS; k++) z[k] += w[s * COLUMNS + k];
      for (let k = 0; k < COLUMNS; k++) z[k] = z[k] * v + bias[k];
      HEADS.forEach(([from, count], head) => {
        const p = softmax(z, from, count);
        for (let k = 0; k < count; k++) {
          const off = share * (p[k] - (y[head] === k ? 1 : 0));
          bias[from + k] -= 0.02 * off;
          if (Math.abs(off) < 1e-3) continue;
          for (const s of slots) {
            const at = s * COLUMNS + from + k;
            const g = off * v + DECAY * w[at];
            seen[at] += g * g;
            w[at] -= (RATE * g) / Math.sqrt(seen[at]);
          }
        }
      });
    }
  }
  return { w, bias };
}

/** The model as a module: one character per weight, "B" for 0. The first answer of each head is the zero point of the others. */
function moduleOf({ w, bias }) {
  const kept = HEADS.flatMap(([from, count]) => Array.from({ length: count - 1 }, (_, k) => [from + k + 1, from]));
  const values = [];
  for (let s = 0; s < ROWS; s++) for (const [k, zero] of kept) values.push(w[s * COLUMNS + k] - w[s * COLUMNS + zero]);
  const hashed = values.slice(0, SLOTS * kept.length);
  const top = hashed.map(Math.abs).sort((a, b) => a - b)[Math.floor(hashed.length * 0.9999)];
  const scale = top / 25;
  const text = hashed.map((v) => String.fromCharCode(66 + Math.max(-25, Math.min(25, Math.round(v / scale))))).join('');
  return `// Made by bench/train-router.mjs from bench/router-data.jsonl. Do not edit.
export const SCALE = ${scale.toPrecision(6)};
export const BIAS = [${kept.map(([k, zero]) => (bias[k] - bias[zero]).toFixed(4)).join(', ')}];
export const GROUPS = ${JSON.stringify(LISTS)};
export const GROUP_WEIGHTS = [${values.slice(hashed.length).map((v) => Math.round(v / scale)).join()}];
export const WEIGHTS = '${text}';
`;
}

/** What the rubric says about a labelled message. */
function rubric({ domain, size, risky }, session, delegate) {
  const bulk = size === 'many' && !risky && session === 'opus' && (domain === 'mechanical' || domain === 'other');
  if (delegate === 'tier' && size !== 'small') {
    if ((domain === '3d' || domain === 'hard') && session !== 'opus') return 'opus';
    if ((domain === 'ui' || domain === 'gameplay') && session === 'haiku') return 'sonnet';
  }
  return bulk ? 'haiku' : 'stay';
}

/** A copy of the plugin's lib folder with another model in it. */
async function libWith(text, dir) {
  fs.cpSync(lib, dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'model.mjs'), text);
  return import(pathToFileURL(path.join(dir, 'tier.mjs')));
}


const target = path.join(lib, 'model.mjs');
// classify.mjs cannot be loaded without a model, so a missing one starts out empty
if (!fs.existsSync(target)) fs.writeFileSync(target, "export const SCALE = 1;\nexport const BIAS = [];\nexport const GROUPS = [];\nexport const GROUP_WEIGHTS = [];\nexport const WEIGHTS = '';\n");
const { request } = await import(pathToFileURL(path.join(lib, 'classify.mjs')));

const data = rows();
if (process.argv.includes('--cv')) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'autoroute-cv-'));
  const total = {};
  const wrong = [];
  try {
    for (const third of [0, 1, 2]) {
      const test = data.filter((r) => r.third === third);
      const { fastRoute } = await libWith(moduleOf(fit(data.filter((r) => r.third !== third), request)), path.join(temp, String(third)));
      const sets = { single: test, pairs: pairs(test, 250, 5) };
      for (const [name, set] of Object.entries(sets)) for (const r of set) for (const session of ['haiku', 'sonnet', 'opus']) {
        const got = fastRoute(r.text, { delegate: 'tier' }, session).note?.match(/autoroute:(\w+)-worker/)?.[1] ?? 'stay';
        const want = rubric(r, session, 'tier');
        const t = (total[`${name} ${session}`] ??= { messages: 0, right: 0, 'wrongly handed over': 0, 'other worker': 0, missed: 0 });
        t.messages++;
        t[got === want ? 'right' : want === 'stay' ? 'wrongly handed over' : got === 'stay' ? 'missed' : 'other worker']++;
        if (got !== want && name === 'single') wrong.push({ session, want, got, ...r });
      }
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
  for (const t of Object.values(total)) t.percent = Number(((100 * t.right) / t.messages).toFixed(1));
  console.table(total);
  if (process.argv.includes('--show')) for (const r of wrong) console.log(JSON.stringify(r));
} else {
  const text = moduleOf(fit(data, request));
  fs.writeFileSync(target, text);
  console.log(`model.mjs: ${text.length} bytes from ${data.length} messages`);
}
