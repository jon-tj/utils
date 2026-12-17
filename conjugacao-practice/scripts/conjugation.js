export const PERSONS = ['eu', 'você', 'nós', 'eles'];

export const TENSES = {
    present: { name: 'Present', short: 'Pres' },
    future: { name: 'Future', short: 'Fut' },
    past: { name: 'Simple past', short: 'Past' },
    imperfect: { name: 'Imperfect past', short: 'Impf' },
    conditional: { name: 'Conditional', short: 'Cond' },
    presentSubj: { name: 'Present subjunctive', short: 'Pres S' },
    imperfectSubj: { name: 'Imperfect subjunctive', short: 'Impf S' },
    futureSubj: { name: 'Future subjunctive', short: 'Fut S' },
};

// One row per tense in the order of TENSES, one form per person in the order of PERSONS (Brazilian spelling)
const TABLE = {
    estar: `
        estou está estamos estão
        estarei estará estaremos estarão
        estive esteve estivemos estiveram
        estava estava estávamos estavam
        estaria estaria estaríamos estariam
        esteja esteja estejamos estejam
        estivesse estivesse estivéssemos estivessem
        estiver estiver estivermos estiverem`,
    ser: `
        sou é somos são
        serei será seremos serão
        fui foi fomos foram
        era era éramos eram
        seria seria seríamos seriam
        seja seja sejamos sejam
        fosse fosse fôssemos fossem
        for for formos forem`,
    querer: `
        quero quer queremos querem
        quererei quererá quereremos quererão
        quis quis quisemos quiseram
        queria queria queríamos queriam
        quereria quereria quereríamos quereriam
        queira queira queiramos queiram
        quisesse quisesse quiséssemos quisessem
        quiser quiser quisermos quiserem`,
    trabalhar: `
        trabalho trabalha trabalhamos trabalham
        trabalharei trabalhará trabalharemos trabalharão
        trabalhei trabalhou trabalhamos trabalharam
        trabalhava trabalhava trabalhávamos trabalhavam
        trabalharia trabalharia trabalharíamos trabalhariam
        trabalhe trabalhe trabalhemos trabalhem
        trabalhasse trabalhasse trabalhássemos trabalhassem
        trabalhar trabalhar trabalharmos trabalharem`,
    comer: `
        como come comemos comem
        comerei comerá comeremos comerão
        comi comeu comemos comeram
        comia comia comíamos comiam
        comeria comeria comeríamos comeriam
        coma coma comamos comam
        comesse comesse comêssemos comessem
        comer comer comermos comerem`,
    ir: `
        vou vai vamos vão
        irei irá iremos irão
        fui foi fomos foram
        ia ia íamos iam
        iria iria iríamos iriam
        vá vá vamos vão
        fosse fosse fôssemos fossem
        for for formos forem`,
    morar: `
        moro mora moramos moram
        morarei morará moraremos morarão
        morei morou moramos moraram
        morava morava morávamos moravam
        moraria moraria moraríamos morariam
        more more moremos morem
        morasse morasse morássemos morassem
        morar morar morarmos morarem`,
    gostar: `
        gosto gosta gostamos gostam
        gostarei gostará gostaremos gostarão
        gostei gostou gostamos gostaram
        gostava gostava gostávamos gostavam
        gostaria gostaria gostaríamos gostariam
        goste goste gostemos gostem
        gostasse gostasse gostássemos gostassem
        gostar gostar gostarmos gostarem`,
    ter: `
        tenho tem temos têm
        terei terá teremos terão
        tive teve tivemos tiveram
        tinha tinha tínhamos tinham
        teria teria teríamos teriam
        tenha tenha tenhamos tenham
        tivesse tivesse tivéssemos tivessem
        tiver tiver tivermos tiverem`,
    sorrir: `
        sorrio sorri sorrimos sorriem
        sorrirei sorrirá sorriremos sorrirão
        sorri sorriu sorrimos sorriram
        sorria sorria sorríamos sorriam
        sorriria sorriria sorriríamos sorririam
        sorria sorria sorriamos sorriam
        sorrisse sorrisse sorríssemos sorrissem
        sorrir sorrir sorrirmos sorrirem`,
    ajudar: `
        ajudo ajuda ajudamos ajudam
        ajudarei ajudará ajudaremos ajudarão
        ajudei ajudou ajudamos ajudaram
        ajudava ajudava ajudávamos ajudavam
        ajudaria ajudaria ajudaríamos ajudariam
        ajude ajude ajudemos ajudem
        ajudasse ajudasse ajudássemos ajudassem
        ajudar ajudar ajudarmos ajudarem`,
    fazer: `
        faço faz fazemos fazem
        farei fará faremos farão
        fiz fez fizemos fizeram
        fazia fazia fazíamos faziam
        faria faria faríamos fariam
        faça faça façamos façam
        fizesse fizesse fizéssemos fizessem
        fizer fizer fizermos fizerem`,
    poder: `
        posso pode podemos podem
        poderei poderá poderemos poderão
        pude pôde pudemos puderam
        podia podia podíamos podiam
        poderia poderia poderíamos poderiam
        possa possa possamos possam
        pudesse pudesse pudéssemos pudessem
        puder puder pudermos puderem`,
    dizer: `
        digo diz dizemos dizem
        direi dirá diremos dirão
        disse disse dissemos disseram
        dizia dizia dizíamos diziam
        diria diria diríamos diriam
        diga diga digamos digam
        dissesse dissesse disséssemos dissessem
        disser disser dissermos disserem`,
    amar: `
        amo ama amamos amam
        amarei amará amaremos amarão
        amei amou amamos amaram
        amava amava amávamos amavam
        amaria amaria amaríamos amariam
        ame ame amemos amem
        amasse amasse amássemos amassem
        amar amar amarmos amarem`,
    adorar: `
        adoro adora adoramos adoram
        adorarei adorará adoraremos adorarão
        adorei adorou adoramos adoraram
        adorava adorava adorávamos adoravam
        adoraria adoraria adoraríamos adorariam
        adore adore adoremos adorem
        adorasse adorasse adorássemos adorassem
        adorar adorar adorarmos adorarem`,
};

const TENSE_IDS = Object.keys(TENSES);

// FORMS[verb][tense] = [eu, você, nós, eles]
export const FORMS = Object.fromEntries(
    Object.entries(TABLE).map(([verb, table]) => {
        const rows = table.trim().split('\n');
        return [verb, Object.fromEntries(TENSE_IDS.map((tense, i) => [tense, rows[i].trim().split(/\s+/)]))];
    }),
);

export const VERBS = Object.keys(FORMS);

export function conjugate({ verb, tense, person }) {
    return FORMS[verb][tense][PERSONS.indexOf(person)];
}

// "c" may stand in for "ç", but every other accent must be right: "faca" passes for "faça", "estao" fails for "estão"
export function checkTypedAnswer(text, answer) {
    const normalize = (s) => s.trim().normalize('NFC').toLowerCase().replaceAll('ç', 'c');
    return normalize(text) === normalize(answer);
}

function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

export function makeQuestion(verb, tense, person) {
    const answer = conjugate({ verb, tense, person });
    const personIndex = PERSONS.indexOf(person);
    // Wrong options are real forms of the same verb: one from the same tense, the rest the same person in other tenses
    const sameTense = shuffle([...FORMS[verb][tense]]).filter((x) => x !== answer);
    const samePerson = shuffle(TENSE_IDS.map((t) => FORMS[verb][t][personIndex])).filter((x) => x !== answer);
    const distractors = [...new Set([sameTense[0], ...samePerson])].slice(0, 3);
    const options = shuffle([answer, ...distractors]);
    return { verb, tense, person, answer, options, correctIndex: options.indexOf(answer) };
}
