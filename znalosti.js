// Ty vs. Ty – co má trenér nastudované: vlastní zápisky z podcastů a studií (žádné citace).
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
  { who: "Studie BJSM 2025", t: "5 205 běžců: co opravdu dělá zranění", url: "https://bjsm.bmj.com/content/59/17/1203", pts: [
    "Zranění přibývalo, když byl jeden běh o víc než 10 % delší než nejdelší za posledních 30 dní. Při víc než dvojnásobku se riziko víc než zdvojnásobilo.",
    "Skok v jednom běhu vadil víc než skok v km za celý týden. Proto se dlouhý běh prodlužuje po malých krocích." ] }
];
