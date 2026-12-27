// Ty vs. Ty – co má trenér nastudované: vlastní zápisky z podcastů, článků a studií (žádné citace).
// Čte je AI trenér (ai.js, jde s každou otázkou) i obrazovka „Z čeho trenér čerpá“. Pravidla z nich používá i výpočet plánu v app.js.
window.COACH_KNOW = [
  { who: "Nick Bare", t: "4 části hybridního tréninku", url: "https://www.youtube.com/watch?v=XkrFYovOaYA", pts: [
    "Týden stojí na třech bězích: lehký, jeden kvalitní, jeden dlouhý. Zhruba 80 % běhání tak, že u toho zvládneš mluvit.",
    "Kvalitní běh = kontrolované nepohodlí, ne vyždímání do dna.",
    "V posilovně zůstává těžká síla s dlouhou pauzou i práce na objem svalů, běh ji nemá vytlačit.",
    "Největší chyba: přidat běhání moc rychle a moc naráz." ] },
  { who: "Nick Bare", t: "Nohy a běhání dohromady", url: "https://www.youtube.com/watch?v=pd-xUaNce2Y", pts: [
    "Nohy bolí nejvíc za 48 hodin po posilování, ne hned druhý den. Počítej s tím dopředu.",
    "Těžké dřepy dávej na začátek týdne, dál od dlouhého běhu. Den na zadní stranu nohou vadí dlouhému běhu míň.",
    "Když nohy po gymu nejdou, lehký běh může nahradit kolo. V běžecké sezóně stačí nohy jednou týdně.",
    "Po každém tréninku si napiš, jak ses cítil, a podle toho uprav další." ] },
  { who: "Nick Bare", t: "Jak při běhání neztratit svaly", url: "https://www.youtube.com/watch?v=6lD907BX49o", pts: [
    "Svaly drží dvě věci: neubrat posilovnu a dojíst energii, kterou běh spálí.",
    "Začátečník a těžší běžec spálí na stejném běhu víc. Časem je běh úspornější a svaly se drží snáz.",
    "Pocit, že hned na začátku slábneš, je běžný a přejde, když jíš dost." ] },
  { who: "Nick Bare", t: "Vše o hybridním tréninku (díl 056)", url: "https://www.youtube.com/watch?v=5W3Y8dj3eb4", pts: [
    "Mezi těžkýma nohama a dlouhým nebo rychlým během nech aspoň 3 dny. Lehký běh na unavených nohách nevadí.",
    "Plán týdne drž, ale den uprav podle toho, jak ses vyspal a cítíš. Týdenní cíl je důležitější než přesný den.",
    "Dva velké tréninky v jeden den dej 4 až 5 hodin a dvě jídla od sebe. První jde to, co je teď priorita.",
    "Netrénuj nalačno. Spánek a jídlo jsou regenerace, masáže a ledovky jen doplněk.",
    "Bolest svalů není důkaz dobrého tréninku. Cíl je zvládnout i ten další." ] },
  { who: "Nick Bare", t: "Jak běžet rychleji a déle (díl 035)", url: "https://www.youtube.com/watch?v=av3-X2L84Ec", pts: [
    "Nejdřív objem lehkých km, teprve na něj rychlost. Rychlost je poleva, základ je dort.",
    "Přidávej kolem 10 % týdně. Zpomaluje spíš únava nohou než dech, proto pomáhají km.",
    "Orientační strop tepu na lehký běh: 180 mínus věk (když neznáš svůj max tep).",
    "Tempo na prahu má být úsilí 7 až 8 z 10. Přináší nejvíc.",
    "Před tvrdým během sacharidy, v těžkých týdnech jich jíst celkově víc.",
    "Lepší je být pořád dobrý než občas skvělý." ] },
  { who: "Alex Viada", t: "Autor knihy Hybrid Athlete (E3 Rehab)", url: "https://www.youtube.com/watch?v=GbYgBxx4dLk", pts: [
    "Každý trénink má přínos i cenu. Ptej se, co dá běhu a co vezme posilovně.",
    "Kvalitní běh těsně pod prahem (asi 95 %) je jako nechat 1 až 2 opakování v rezervě: skoro stejný přínos a druhý den zvládneš těžké nohy.",
    "Kdo běhá jen 3 až 4 hodiny týdně, může mít tvrdší práce o něco víc než 20 %, ale chytře. Dlouhý běh nemusí být jen líný.",
    "Když nejdou trefit plánovaná tempa, něco je špatně. Hledej proč a uprav další trénink.",
    "Jeden moc tvrdý trénink nic nezkazí. Pocit z regenerace je často přesnější než číslo z hodinek." ] },
  { who: "Marathon Handbook", t: "Jak zaběhnout nejlepší půlmaraton", url: "https://www.youtube.com/watch?v=9qg7p-Ry4qo", pts: [
    "Na půlmaraton stačí asi 12 týdnů, když máš základ.",
    "Základ tvrdé práce je práh = tempo, které udržíš zhruba hodinu. Nejčastější chyba je běhat ho moc rychle.",
    "Ke konci přejdi na závodní tempo: 4 až 5× 1,6 km, postupně s kratší pauzou, nebo 3× 10 až 12 minut.",
    "Nejdelší běh u zkušeného klidně kolem délky závodu. Nad 2 hodiny počítej s delší regenerací.",
    "Závod běž rovnoměrně. Mezi 16. a 19. km to bolí každého, připrav si, co si řekneš.",
    "Gel asi po 30 minutách a po hodině. Vyzkoušej ho v tréninku. Rozklus 10 až 15 minut." ] },
  { who: "The Running Channel", t: "Klíčové tréninky na rychlejší půlmaraton", url: "https://www.youtube.com/watch?v=0D2w8HdOzNY", pts: [
    "Žádný jeden trénink tě nezmění, rozhoduje pravidelnost.",
    "Běh na prahu každý týden až dva.",
    "Trénuj i rychleji než závodní tempo, ať ti pak připadá pohodlné: 5× 2 km střídavě tempo na 10 km a tempo na půlmaraton.",
    "Dlouhý běh se dá rozdělit a dát do něj kusy v závodním tempu." ] },
  { who: "Strength Running", t: "Návrat k běhu po pauze", url: "https://www.youtube.com/watch?v=YBl77gdOMvo", pts: [
    "Po měsíci bez běhu se kondice ztrácí méně než odolnost šlach, kloubů a kostí. Dech stačí, nohy ještě ne.",
    "Pořadí návratu: pravidelnost, lehké běhy a posilování. Pak krátké rovinky, lehčí rychlý běh a až nakonec opravdu dlouhý běh.",
    "První dva týdny neřeš tempo ani výkon." ] },
  { who: "Steve Magness", t: "Trénink pro amatéry pod 80 km týdně", url: "https://www.youtube.com/watch?v=aVo-z_yqmzw", pts: [
    "Nejdřív pojmenuj, co tě brzdí: čas, únava, vytrvalost, nebo rychlost. Podle toho se skládá plán.",
    "Nejvíc užitku dá lehký běh dlouhý 45 až 60 minut. Lepší méně delších běhů než každý den dvacet minut.",
    "Jednou týdně práce těsně pod prahem: začni na 15 minutách celkem a postupně dojdi na 25 až 30. Jak to rozdělíš na úseky, je skoro jedno.",
    "Rovinky svižně a s dobrým pocitem, ne sprint. Učí nohy běžet rychleji, neunaví.",
    "Rychlý trénink má končit na 6 až 7 z 10. Kratší úseky se trefí líp než dlouhé.",
    "Na půlmaraton zhruba tři tréninky u prahu nebo v závodním tempu na jeden opravdu rychlý. Nejtvrdší práce patří až do posledních 4 až 6 týdnů a nejvýš jednou týdně." ] },
  { who: "Steve Magness", t: "Jak na dlouhý běh", url: "https://www.youtube.com/watch?v=Qcnlhzw0dQY", pts: [
    "Nejdřív prodlužuj v klidu, tempo do dlouhého běhu přidej, až když tě ta délka nepřekvapí. Nikdy obojí naráz.",
    "Tempo v dlouhém běhu patří na konec, když už jsou nohy unavené. To učí tělo to, co přijde v závodě.",
    "Dlouhý běh s tempem je tvrdý trénink: po něm 2 až 3 lehčí dny.",
    "Pomalejší běžec má hlídat čas na nohou, ne kopírovat kilometry elity." ] },
  { who: "Steve Magness", t: "Ladění na závod", url: "https://www.youtube.com/watch?v=qFwSx5ZTcEY", pts: [
    "Studie radí ubírat 2 až 3 týdny o 40 až 60 %. Elitní běžci ale často ubírají jen posledních 7 až 10 dní. Kolik ubrat, záleží na tom, jak unavený do toho jdeš.",
    "Nech stejný počet běhů a stejné dny, jen je zkrať. Tělo má rádo zvyk.",
    "V posledním týdnu jeden trénink asi na 70 % běžné dávky, nic nového a nic tvrdého navíc.",
    "Těžké nohy před závodem často spraví pár krátkých rovinek, ne další odpočinek." ] },
  { who: "Marius Bakken", t: "Norská metoda pro běžné běžce", url: "https://www.youtube.com/watch?v=yYu4bAHjluI", pts: [
    "Lehký běh pod 70 % maximálního tepu. Když ho běžíš o trochu tvrději, zaplatíš to v dalším rychlém tréninku.",
    "Práce pod prahem je 80 až 87 % maximálního tepu, o kousek pomaleji než tempo na půlmaraton. Třeba 5× 6 minut.",
    "Nad 90 % maxima trvá regenerace jednou den a jindy tři, proto nejvýš jednou týdně.",
    "Varování před přetížením: několik dní po sobě těžké nohy do schodů, buzení ve 4 až 5 ráno, nechuť do všeho. Když se sejde víc věcí, uber.",
    "Po nemoci nebo pauze se dobře vrací na 45 s běh a 15 s chůze, 15 až 30 opakování.",
    "Z tréninku odcházej s něčím v nádrži. Kdo se cítí dobře, vydrží trénovat." ] },
  { who: "Stephen Seiler", t: "Autor pravidla 80/20", url: "https://www.youtube.com/watch?v=uXJW3bzDSvE", pts: [
    "80/20 se počítá hlavně na tréninky a je to vodítko, ne svěrací kazajka.",
    "Lehký běh poznáš tak, že vnímáš okolí, zvládneš mluvit, tep pořád neroste a po doběhu máš hned hlad.",
    "Nejjistější cesta ke stagnaci je běhat každý den stejně a napůl tvrdě.",
    "Tvrdý den dělá intenzita krát délka. Většinou je lepší o něco ubrat a vydržet víc minut.",
    "Když tep nejde nahoru a nohy jsou těžké, je to únava, ne důvod přidat.",
    "Když se ptáš, jestli potřebuješ volno, odpověď už většinou znáš.",
    "Tajemství nejlepších je nudné: dlouho byli zdraví a trénovali pravidelně." ] },
  { who: "Fergus Crawley", t: "Rady pro těžšího běžce", url: "https://www.youtube.com/watch?v=LvU4D6YTv7w", pts: [
    "Těžší tělo dává do nohou větší náraz. Objem přidávej opatrně a nejdřív v klidu.",
    "Kratší a rychlejší krok, noha dopadá pod tělo. Jeho host šel ze 150 na 170 až 175 kroků za minutu a zbavil se bolestí holení.",
    "Boty s místem vpředu, noha se při běhu roztáhne. Na dlouhý běh něco proti odřeninám.",
    "Neporovnávej se s lehčími běžci, porovnávej se sám se sebou." ] },
  { who: "David Roche", t: "Sacharidy při běhu", url: "https://www.youtube.com/watch?v=b5a1VMLRaPU", pts: [
    "Lehký běh do hodiny: nic brát nemusíš. Lehký běh 1 až 2 hodiny: 40 až 60 g sacharidů za hodinu.",
    "Tvrdý běh do 90 minut: kolem 60 g za hodinu. Pomáhá to i hlavě, nejen svalům.",
    "V závodě ber jen to, co máš vyzkoušené z tréninku.",
    "Je velký zastánce vysokých dávek (75 až 90 g a víc). To je pro dlouhé závody a zvyklý žaludek, na půlmaraton to není nutné.",
    "Dobře najezený trénink = lepší další den. Hlad tělo přepne do úsporného režimu." ] },
  { who: "Patrik Vebr", t: "Jak trénuje jeden z nejrychlejších Čechů (Medicína 3.0, volná část)", url: "https://www.youtube.com/watch?v=iiBhaLpK0Lo", pts: [
    "Čím víc svoje svěřence zpomalil v lehkých bězích, tím rychlejší byli v závodech. Sám má lehce 80 až 85 %.",
    "Při 5 až 6 trénincích týdně běhej pomalu opravdu pomalu a rychle opravdu rychle.",
    "Na lehkém běhu si na hodinkách nech jen vzdálenost, ať tě tempo neláká.",
    "Když ráno cítíš nemoc a potvrdí to i tep nebo HRV, uber hned. Když se cítíš dobře, jedno špatné číslo z hodinek nic neznamená.",
    "Zapisuj si pocit, spánek i jídlo, ať se dá zpětně najít, co fungovalo." ] },
  { who: "Jiří Homoláč", t: "Kilometry Jiřího Ježka (Radiožurnál Sport)", url: "https://www.youtube.com/watch?v=JkF5BGvLFPA", pts: [
    "Dvanáct týdnů od Nového roku je na jarní půlmaraton ideální doba, když nemáš výpadek.",
    "S teplotou se neběhá a prášky ji jen zamaskují.",
    "Regenerace je součást tréninku. Základ je jídlo, pití a spánek, válec a masáže jsou nadstavba.",
    "Plán na týden dopředu, po týdnu vyhodnotit pocit a upravit.",
    "Střídej kopce, fartlek, tempo a dlouhý běh. Pořád stejná trasa znamená stagnaci.",
    "Karbonové boty si nech na závod a tvrdé tréninky." ] },
  { who: "Radomil Vašík", t: "Jak na silový trénink a běh", url: "https://www.youtube.com/watch?v=wYqLfhdtkg4", pts: [
    "Dva plány se nedají jen sečíst. Když jsou síla a běh v jednom tréninku, uber objem obojího zhruba na půl.",
    "Těžké dávej k těžkému a lehké k lehkému: nohy v jeden den s rychlým během, vršek těla s lehkým během. Mezi tím se tělo stihne zotavit.",
    "Rychlý běh den před nohama nohy zhorší. Nejtěžší nohy dej na začátek týdne, dokud jsi čerstvý.",
    "Rovinky 80 až 150 m asi na 70 až 75 % s úplným odpočinkem. Jde o techniku, ne o únavu.",
    "Obojí poroste pomaleji, než kdybys dělal jen jedno. To není chyba plánu." ] },
  { who: "Miloš Škorpil a trenér Mašek", t: "České plány na půlmaraton (Svět běhu)", url: "https://www.svetbehu.cz/treninkove-plany-na-pulmaraton-od-zkusenych-treneru/", pts: [
    "První 2 km běž o 5 až 10 s/km pomaleji než cíl, drž tempo do 15. km a zrychli až potom.",
    "Na občerstvovačce klidně pár vteřin jdi a v klidu se napij.",
    "Tři týdny přidávat, jeden odpočinkový. Jednou až dvakrát si před závodem zkus kontrolní běh na 5 nebo 10 km.",
    "Na začátku přípravy členitý terén, hlavně dlouhé běhy. Blíž k závodu povrch, na kterém poběžíš.",
    "Střed těla 1 až 2× týdně po 20 minutách." ] },
  { who: "Filip Peřinka", t: "Plán na půlmaraton pod 2 hodiny (Svět běhu)", url: "https://www.svetbehu.cz/treninkove-plany-na-pulmaraton-od-zkusenych-treneru/", pts: [
    "Tempo roste po minutách: od 3× 7 min přes 3× 12 až na 3× 20 min, asi 5:30 až 5:40 na km.",
    "Poslední měsíc přejde na úseky rychlejší než závod: 10× 1 km, 5× 2 km, 3× 3 km kolem 5:00 až 5:20.",
    "Dlouhý běh jde od 10 do 17 km v klidu, poslední tři týdny před závodem se zkracuje.",
    "Lehké běhy 6:00 až 6:15, regenerační pomaleji než 6:30. Jeho plán má 5 běhů týdně, nepřenášej ho celý na 3 běhy.",
    "Zameškaný trénink se nedá dohnat za měsíc. Pak je lepší upravit cíl." ] },
  { who: "Miloš Škorpil", t: "Neběhejte každý trénink naplno (Svět běhu)", url: "https://www.svetbehu.cz/trenink-na-pulmaraton-s-milosem-skorpilem-nebehejte-kazdy-trenink-naplno-je-to-kontraproduktivni/", pts: [
    "Na půlmaraton stačí 3 až 4 běhy týdně.",
    "Největší chyba je chtít být každý trénink rychlejší než minule, na stejné trase a stejné délce.",
    "Krátké úseky běhej v tempu na 5 km, dlouhé v tempu na 10 km.",
    "Prodlužuj let, ne krok. Do předklonu se netlač." ] },
  { who: "Miloš Škorpil", t: "Hobby běžec by neměl běhat podle tempa, ale na minuty", url: "https://www.youtube.com/watch?v=fcHsw2XNHiI", pts: [
    "Po delším výpadku plánuj na minuty, ne na km: 20, pak 25, tempo neřešit.",
    "Tempo určuje dech. V každé chvíli musíš zvládnout plný nádech, jinak zpomal. Přejít do chůze není selhání.",
    "Začátek s intervaly: 4× 2 min rychle a 2 min pomalu, další týden 6×, pak 8× a čtvrtý týden zase ubrat.",
    "Po intervalech i po dlouhém běhu patří jen lehký klus.",
    "Došlapuj pod tělo, ne před sebe. Došlap daleko vpředu brzdí a přetěžuje." ] },
  { who: "Martin Levý", t: "Trenér o botách, vytrvalosti a technice", url: "https://www.youtube.com/watch?v=mQb7q4D1F_M", pts: [
    "Nejdřív obecná vytrvalost, teprve pak závodní tempo.",
    "Občas běž v terénu, zapojí se stabilita a mění se krok.",
    "Závodní karbonové boty pomalejšímu běžci moc nedají, pomaleji než 5:30 na km podle něj vůbec. Na trénink pohodlné objemové boty a počítat jejich kilometry.",
    "Hodinky jsou dobrý sluha a špatný pán. Kvůli číslu nic nedobíhej." ] },
  { who: "Ať to běhá (Novák, Vebr, Vaš)", t: "Význam pomalého běhu", url: "https://www.youtube.com/watch?v=d4bJMn9V_-0", pts: [
    "Lehký běh je zhruba o 90 s/km pomalejší než závodní tempo na půlmaraton. Je to orientačně, první je test mluvením.",
    "Při 2 až 3 bězích týdně se dá základ doplnit kolem nebo rotopedem, bez nárazů do nohou.",
    "V kopcích neřeš tempo, ale úsilí nebo tep. Zvlněný závod chce natrénovat delší kopce, jinak nohy odejdou v seběhu.",
    "Hodinky na zápěstí měří tep použitelně při souvislém běhu, u úseků a rovinek ne. Přesnější je hrudní pás.",
    "Rychlý trénink dokonči s rezervou. Doběhnout plán za každou cenu je chyba." ] },
  { who: "Jiří Homoláč", t: "BETRI CAST 44: návrat po pauze a trénink hobíků", url: "https://www.youtube.com/watch?v=-cBr81TQ1gw", pts: [
    "I on se po šesti týdnech volna vrací během na 6 km úplně volně. Nejčastější chyba je začít z nuly rovnou dlouhým během.",
    "Tep ber jako trend: stejný okruh, stejné tempo. O 10 tepů víc něco znamená, o 2 ne.",
    "S nachlazením netrénuj, sám tím jednou ztratil dva týdny.",
    "Když je hlava unavená, dej místo přesných úseků fartlek, třeba 20× 1 min rychle a 1 min volně.",
    "Na dlouhém a těžkém běhu pij a ber sacharidy, regenerace je pak rychlejší. Jíst až ve chvíli, kdy jsi prázdný, je pozdě." ] },
  { who: "David Vaš", t: "Trenér běhu doporučuje (Inspiro)", url: "https://www.youtube.com/watch?v=qzO_N3BahSI", pts: [
    "Trénuj tak, abys to stihl zregenerovat. Trénink končí s velkou rezervou a právě ta tě posune.",
    "Pojistka lehkého běhu: zvládneš dýchat jen nosem. Když ne, zpomal (s rýmou to neplatí).",
    "Rychlý trénink: 5 až 10 min volně, protažení v pohybu, abeceda, rovinky, hlavní část, výklus. Sprint nikdy za studena.",
    "Píchavá bolest = zastavit a vyřešit, ne doběhnout.",
    "Spánek 7 až 8 hodin má přednost před ranním během. Po těžkém tréninku se brzy najez a nebuď dlouho v deficitu.",
    "Na závod nic nového: boty, oblečení i gely musí být vyzkoušené.",
    "Boty asi o palec delší, ideálně střídat dva páry. Vybíhej tak, že ti je první minuty mírně chladno." ] },
  { who: "Emil Zátopek", t: "Rozbor jeho tréninku od trenéra Pavla Nováka", url: "https://www.ceskybezec.cz/trenink-podle-zatopka/", pts: [
    "Kdo chce závodit rychle, musí občas rychle trénovat. Pomalé kilometry samy nestačí.",
    "Jeho stovky úseků nekopíruj, riziko zranění je obrovské. Ber si princip: střídat rychlosti a mezi úseky klusat.",
    "Trénink je informace pro tělo. Skládej ho na sebe, ne podle hvězdy." ] },
  { who: "Studie BJSM 2025", t: "5 205 běžců: co opravdu dělá zranění", url: "https://bjsm.bmj.com/content/59/17/1203", pts: [
    "Zranění přibývalo, když byl jeden běh o víc než 10 % delší než nejdelší za posledních 30 dní. Při víc než dvojnásobku se riziko víc než zdvojnásobilo.",
    "Skok v jednom běhu vadil víc než skok v km za celý týden. Proto se dlouhý běh prodlužuje po malých krocích." ] }
];
