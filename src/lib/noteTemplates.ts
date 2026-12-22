import { uiLanguage, uiLocale } from './language'
import { dayKey } from './notebooks'
import { getPref, setPref } from './prefs'

// Layouts to start a note from. Each line is written once in English and once in French, with ¦ between them; {date},
// {time}, {week} and {weekday} are filled in as the note is made. Lines starting "- [ ]" become tasks, "Q:" and "A:"
// become flashcards, "> [!tip]" a coloured box.
type Raw = [id: string, icon: string, name: string, about: string, body: string]
const half = (text: string) => text.split('¦')[uiLanguage() === 'fr' ? 1 : 0] ?? text.split('¦')[0]

const GROUPS: Record<string, Raw[]> = {
  'Everyday¦Au quotidien': [
    ['todo', '✅', 'To do¦À faire', 'A list for now, one for later¦Une liste pour maintenant, une pour plus tard', '## Now¦## Maintenant\n- [ ] \n- [ ] \n## Later¦## Plus tard\n- [ ] '],
    ['day', '☀️', 'Plan of the day¦Plan du jour', 'Three things that matter, then the hours¦Trois choses qui comptent, puis les heures', '# {weekday}\n**Three things that matter**¦**Trois choses qui comptent**\n- [ ] \n- [ ] \n- [ ] \n## Morning¦## Matin\n- \n## Afternoon¦## Après-midi\n- \n## Evening¦## Soir\n- '],
    ['week', '🗓️', 'Plan of the week¦Plan de la semaine', 'A line for each day¦Une ligne par jour', '# Week {week}¦# Semaine {week}\n**This week is about**¦**Cette semaine sert à**\n\n## Monday¦## Lundi\n- [ ] \n## Tuesday¦## Mardi\n- [ ] \n## Wednesday¦## Mercredi\n- [ ] \n## Thursday¦## Jeudi\n- [ ] \n## Friday¦## Vendredi\n- [ ] \n## Weekend¦## Week-end\n- [ ] '],
    ['shopping', '🛒', 'Shopping list¦Liste de courses', 'By the parts of the shop¦Par rayon', '## Fruit and vegetables¦## Fruits et légumes\n- [ ] \n## Fresh¦## Frais\n- [ ] \n## Cupboard¦## Épicerie\n- [ ] \n## Home¦## Maison\n- [ ] '],
    ['recipe', '🍲', 'Recipe¦Recette', 'What you need, what you do¦Ingrédients et étapes', '# Name of the dish¦# Nom du plat\n**For**: 4 · **Time**: 30 min¦**Pour** : 4 · **Durée** : 30 min\n## You need¦## Ingrédients\n- [ ] \n- [ ] \n## Steps¦## Étapes\n1. \n2. \n> [!tip] Next time¦> [!tip] La prochaine fois\n> '],
    ['packing', '🧳', 'Packing list¦Valise', 'Nothing left behind¦Pour ne rien oublier', '## Papers and money¦## Papiers et argent\n- [ ] Passport or identity card¦- [ ] Passeport ou carte d’identité\n- [ ] Tickets¦- [ ] Billets\n## Clothes¦## Vêtements\n- [ ] \n## Washing¦## Toilette\n- [ ] \n## Chargers¦## Chargeurs\n- [ ] Phone¦- [ ] Téléphone'],
    ['travel', '✈️', 'Trip¦Voyage', 'Days, places and bookings¦Jours, lieux et réservations', '# Where to¦# Destination\n| Day | Place | Booked |¦| Jour | Lieu | Réservé |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n## To see¦## À voir\n- [ ] \n## To eat¦## À goûter\n- [ ] \n## Good to know¦## Bon à savoir\n- '],
    ['money', '💶', 'Budget¦Budget', 'In, out and what is left¦Entrées, sorties et reste', '| What | In | Out |¦| Quoi | Entrée | Sortie |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n```calc\n# in - out¦# entrées - sorties\n1200 - 850\n```'],
    ['gift', '🎁', 'Gift ideas¦Idées de cadeaux', 'For whom, and what they like¦Pour qui, et ce qui plaît', '| Who | Likes | Idea |¦| Qui | Aime | Idée |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |'],
    ['habit', '🌱', 'Habit¦Habitude', 'Seven days, small on purpose¦Sept jours, volontairement petits', '# The habit¦# L’habitude\n**So small I cannot say no**:¦**Si petit que je ne peux pas dire non** :\n**After I…, I will…**:¦**Après avoir…, je vais…** :\n- [ ] Day 1¦- [ ] Jour 1\n- [ ] Day 2¦- [ ] Jour 2\n- [ ] Day 3¦- [ ] Jour 3\n- [ ] Day 4¦- [ ] Jour 4\n- [ ] Day 5¦- [ ] Jour 5\n- [ ] Day 6¦- [ ] Jour 6\n- [ ] Day 7¦- [ ] Jour 7'],
  ],
  'Feelings and journal¦Émotions et journal': [
    ['dump', '🌀', 'Empty my head¦Vider ma tête', 'Everything out, sorted after¦Tout sortir, trier après', '**Everything on my mind, in any order**¦**Tout ce qui me trotte en tête, dans le désordre**\n- \n- \n- \n**What I can do something about**¦**Ce sur quoi je peux agir**\n- [ ] \n**What I can let go of**¦**Ce que je peux laisser**\n- '],
    ['gratitude', '🙏', 'Gratitude¦Gratitude', 'Three good things, and why¦Trois bonnes choses, et pourquoi', '**Three good things today**¦**Trois bonnes choses aujourd’hui**\n1. \n2. \n3. \n**Someone I am glad of, and why**¦**Une personne dont je suis heureux, et pourquoi**\n'],
    ['evening', '🌙', 'End of the day¦Fin de journée', 'Close the day kindly¦Refermer la journée en douceur', '**What went well**¦**Ce qui s’est bien passé**\n- \n**What was heavy**¦**Ce qui a pesé**\n- \n**What I learned**¦**Ce que j’ai appris**\n- \n**Tomorrow, first**¦**Demain, d’abord**\n- [ ] '],
    ['morning', '🌅', 'Morning pages¦Pages du matin', 'Write without stopping¦Écrire sans s’arrêter', '> [!tip] Do not stop, do not correct. Nobody reads this.¦> [!tip] Sans s’arrêter, sans corriger. Personne ne lira.\n\nRight now I feel ¦En ce moment, je me sens '],
    ['worry', '🫧', 'Untangle a worry¦Démêler une inquiétude', 'Look at it, then at the facts¦La regarder, puis regarder les faits', '**What worries me**¦**Ce qui m’inquiète**\n\n**What I know for sure**¦**Ce que je sais avec certitude**\n- \n**What I am guessing**¦**Ce que je suppose**\n- \n**What I would tell a friend**¦**Ce que je dirais à un ami**\n\n**One small next step**¦**Un petit pas**\n- [ ] '],
    ['letter', '💌', 'A letter I will not send¦Une lettre que je n’enverrai pas', 'Say it all here¦Tout dire ici', 'Dear ¦Cher \n\nI never told you ¦Je ne t’ai jamais dit \n\nWhat I wish is ¦Ce que je souhaite, c’est \n'],
    ['future', '🔭', 'Letter to my future self¦Lettre à moi plus tard', 'Come back to it in a year¦À rouvrir dans un an', '*{date}*\n\nWhere I am as I write this:¦Où j’en suis en écrivant :\n\nWhat I hope is true by now:¦Ce que j’espère être vrai :\n\nWhat I do not want to forget:¦Ce que je ne veux pas oublier :\n'],
    ['dream', '💭', 'Dream¦Rêve', 'Before it fades¦Avant qu’il s’efface', '**What happened**¦**Ce qui s’est passé**\n\n**Who and where**¦**Qui et où**\n- \n**How it felt**¦**Ce que je ressentais**\n\n**What it makes me think of**¦**Ce à quoi cela me fait penser**\n'],
    ['wins', '🏆', 'Small wins¦Petites victoires', 'Proof for a hard day¦Des preuves pour un jour difficile', '- {date}: \n- \n- '],
    ['month', '🌗', 'Look back at the month¦Bilan du mois', 'Keep, stop, start¦Garder, arrêter, commencer', '**In three words**¦**En trois mots**\n\n**The best moment**¦**Le meilleur moment**\n\n**Keep**¦**Garder**\n- \n**Stop**¦**Arrêter**\n- \n**Start**¦**Commencer**\n- [ ] '],
  ],
  'Study¦Études': [
    ['cornell', '📓', 'Cornell notes¦Notes Cornell', 'Cues, notes and a summary¦Questions, notes et résumé', '## Topic¦## Sujet\n**Cues and questions**¦**Indices et questions**\n- \n**Notes**\n- \n**Summary**¦**Résumé**\n'],
    ['lecture', '🎓', 'Lecture¦Cours', 'What was said, what to ask¦Ce qui a été dit, ce qu’il faut demander', '# Lecture¦# Cours\n*{date}*\n## Key points¦## Points clés\n- \n## Will be in the exam¦## Sera à l’examen\n- \n> [!question] To ask¦> [!question] À demander\n> \n- [ ] Read again before next time¦- [ ] Relire avant la prochaine fois'],
    ['cards', '🃏', 'Questions and answers¦Questions et réponses', 'Each becomes a flashcard¦Chacune devient une carte', 'Q: \n\nA: \n\nQ: \n\nA: \n'],
    ['feynman', '🧒', 'Explain it simply¦Expliquer simplement', 'The Feynman method¦La méthode Feynman', '**The idea**¦**L’idée**\n\n**As I would tell a child**¦**Comme je le dirais à un enfant**\n\n**Where I got stuck**¦**Là où j’ai buté**\n- \n**Said again, simpler**¦**Redit plus simplement**\n'],
    ['chapter', '📖', 'Chapter summary¦Résumé de chapitre', 'The idea, the points, the gaps¦L’idée, les points, les trous', '**Main idea**¦**Idée principale**\n\n**Key points**¦**Points clés**\n- \n- \n- \n**What I still do not understand**¦**Ce que je ne comprends pas encore**\n- '],
    ['terms', '🔤', 'Key terms¦Termes clés', 'A small dictionary¦Un petit dictionnaire', '| Term | Meaning |¦| Terme | Sens |\n| --- | --- |\n|  |  |\n|  |  |\n|  |  |'],
    ['essay', '✍️', 'Essay plan¦Plan de dissertation', 'Question, claim, arguments¦Question, thèse, arguments', '**Question**\n\n**My answer in one sentence**¦**Ma réponse en une phrase**\n\n## 1. \n- Evidence:¦- Preuve :\n## 2. \n- Evidence:¦- Preuve :\n## 3. \n- Evidence:¦- Preuve :\n## Against¦## Objections\n- \n## Conclusion\n'],
    ['lab', '🧪', 'Experiment¦Expérience', 'Aim, method, results¦But, méthode, résultats', '**Aim**¦**But**\n\n**Hypothesis**¦**Hypothèse**\n\n**Method**¦**Méthode**\n1. \n2. \n**Results**¦**Résultats**\n| Trial | Value |¦| Essai | Valeur |\n| --- | --- |\n| 1 |  |\n| 2 |  |\n**What it means**¦**Ce que cela signifie**\n'],
    ['exam', '🎯', 'Exam countdown¦Compte à rebours', 'Topics by how sure you are¦Les sujets selon votre assurance', '**Exam on**: ¦**Examen le** : \n| Topic | Sure? | Revised |¦| Sujet | Sûr ? | Révisé |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n- [ ] Past paper 1¦- [ ] Annale 1\n- [ ] Past paper 2¦- [ ] Annale 2'],
    ['language', '🗣️', 'Words in a new language¦Mots d’une langue', 'Word, meaning, a sentence¦Mot, sens, une phrase', '| Word | Meaning | In a sentence |¦| Mot | Sens | Dans une phrase |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |'],
    ['mistakes', '🩹', 'Mistake log¦Carnet d’erreurs', 'Wrong once, never twice¦Une fois, pas deux', '**The question**¦**La question**\n\n**What I wrote**¦**Ce que j’ai écrit**\n\n**What is right, and why**¦**Ce qui est juste, et pourquoi**\n\n> [!warning] Next time I will¦> [!warning] La prochaine fois, je vais\n> '],
  ],
  'Reading¦Lecture': [
    ['book', '📚', 'Book review¦Critique de livre', 'Stars, a line, who it is for¦Étoiles, une phrase, pour qui', '**★★★★☆**\n**In one sentence**¦**En une phrase**\n\n**What stayed with me**¦**Ce qui m’est resté**\n- \n**Best line**¦**La plus belle phrase**\n> \n\n**Who should read it**¦**À qui le conseiller**\n'],
    ['paper', '📄', 'Research paper¦Article scientifique', 'Question, method, finding, doubt¦Question, méthode, résultat, doute', '**Question**\n\n**Method**¦**Méthode**\n\n**Finding**¦**Résultat**\n\n**What I doubt**¦**Ce dont je doute**\n- \n**Use for my work**¦**Utile pour moi**\n- '],
    ['characters', '🎭', 'Who is who¦Qui est qui', 'Characters and what ties them¦Les personnages et leurs liens', '| Name | Who | Wants |¦| Nom | Qui | Veut |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n```mermaid\nflowchart LR\n  A --> B\n```'],
    ['quotes', '❝', 'Lines to keep¦Phrases à garder', 'With what they made you think¦Avec ce qu’elles évoquent', '> \n\nWhy:¦Pourquoi :\n\n> \n\nWhy:¦Pourquoi :\n'],
    ['argue', '⚖️', 'Argue with the author¦Débattre avec l’auteur', 'Their claim, your reply¦Sa thèse, votre réponse', '**They say**¦**L’auteur dit**\n\n**I agree because**¦**Je suis d’accord car**\n- \n**I doubt it because**¦**J’en doute car**\n- \n**What would settle it**¦**Ce qui trancherait**\n'],
  ],
  'Ideas and projects¦Idées et projets': [
    ['idea', '💡', 'Idea¦Idée', 'What, why, first step¦Quoi, pourquoi, premier pas', '**The idea**¦**L’idée**\n\n**Why it excites me**¦**Pourquoi elle m’enthousiasme**\n\n**Who it helps**¦**Qui elle aide**\n\n**The smallest version**¦**La plus petite version**\n\n- [ ] First step¦- [ ] Premier pas'],
    ['brainstorm', '🌩️', 'Brainstorm¦Remue-méninges', 'Ten ideas, bad ones welcome¦Dix idées, même mauvaises', '**The question**¦**La question**\n\n1. \n2. \n3. \n4. \n5. \n6. \n7. \n8. \n9. \n10. \n\n**The two I keep**¦**Les deux que je garde**\n- '],
    ['project', '🚀', 'Project¦Projet', 'Goal, steps, risks¦But, étapes, risques', '**Done looks like**¦**Terminé, cela ressemble à**\n\n## Steps¦## Étapes\n- [ ] \n- [ ] \n- [ ] \n> [!warning] What could go wrong¦> [!warning] Ce qui pourrait mal tourner\n> \n## Log¦## Suivi\n- {date}: '],
    ['meeting', '🤝', 'Meeting¦Réunion', 'Who, what was decided, who does what¦Qui, décisions, qui fait quoi', '*{date}, {time}*\n**With**: ¦**Avec** : \n## To discuss¦## Ordre du jour\n- \n## Decided¦## Décidé\n- \n## To do¦## À faire\n- [ ] '],
    ['decision', '🧭', 'Decision¦Décision', 'Choices, for and against¦Choix, pour et contre', '**What I must decide**¦**Ce que je dois décider**\n\n| Choice | For | Against |¦| Choix | Pour | Contre |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n**My gut says**¦**Mon instinct dit**\n\n**I decide**¦**Je décide**\n'],
    ['swot', '🧩', 'Strengths and weaknesses¦Forces et faiblesses', 'SWOT, four boxes¦SWOT en quatre cases', '> [!success] Strengths¦> [!success] Forces\n> \n\n> [!warning] Weaknesses¦> [!warning] Faiblesses\n> \n\n> [!tip] Chances¦> [!tip] Opportunités\n> \n\n> [!danger] Threats¦> [!danger] Menaces\n> '],
    ['retro', '🔁', 'Look back at a project¦Bilan de projet', 'Good, bad, next time¦Bien, moins bien, la suite', '**Went well**¦**Bien**\n- \n**Went badly**¦**Moins bien**\n- \n**Next time**¦**La prochaine fois**\n- [ ] '],
    ['goals', '⛰️', 'Goals¦Objectifs', 'One goal, three measures¦Un but, trois mesures', '# The goal¦# L’objectif\n**Why it matters**¦**Pourquoi c’est important**\n\n- [ ] Measure 1¦- [ ] Mesure 1\n- [ ] Measure 2¦- [ ] Mesure 2\n- [ ] Measure 3¦- [ ] Mesure 3'],
    ['five', '❓', 'Five whys¦Les cinq pourquoi', 'Down to the real cause¦Jusqu’à la vraie cause', '**The problem**¦**Le problème**\n\n1. Why?¦1. Pourquoi ?\n2. Why?¦2. Pourquoi ?\n3. Why?¦3. Pourquoi ?\n4. Why?¦4. Pourquoi ?\n5. Why?¦5. Pourquoi ?\n\n**The real cause**¦**La vraie cause**\n'],
  ],
  'Writing¦Écriture': [
    ['story', '🪶', 'Story¦Histoire', 'Someone wants something¦Quelqu’un veut quelque chose', '**Who**¦**Qui**\n\n**Wants**¦**Veut**\n\n**But**¦**Mais**\n\n**So**¦**Alors**\n\n---\n\n'],
    ['scene', '🎬', 'Scene¦Scène', 'Place, people, what changes¦Lieu, gens, ce qui change', '**Where and when**¦**Où et quand**\n\n**Who is there**¦**Qui est là**\n\n**What changes**¦**Ce qui change**\n\n---\n\n'],
    ['character', '🧑‍🎨', 'Character¦Personnage', 'Wants, fears, a secret¦Désirs, peurs, un secret', '**Name**¦**Nom**\n\n**Wants**¦**Veut**\n\n**Is afraid of**¦**A peur de**\n\n**A secret**¦**Un secret**\n\n**How they talk**¦**Sa façon de parler**\n> '],
    ['poem', '🌸', 'Poem¦Poème', 'A haiku to start¦Un haïku pour commencer', '*five*¦*cinq*\n\n*seven*¦*sept*\n\n*five*¦*cinq*\n'],
    ['song', '🎵', 'Song¦Chanson', 'Verse, chorus, bridge¦Couplet, refrain, pont', '## Verse 1¦## Couplet 1\n\n## Chorus¦## Refrain\n\n## Verse 2¦## Couplet 2\n\n## Bridge¦## Pont\n'],
    ['article', '📰', 'Article¦Article', 'Hook, points, ending¦Accroche, points, fin', '# Title¦# Titre\n**The hook**¦**L’accroche**\n\n## Point 1\n\n## Point 2\n\n## Point 3\n\n**Leave them with**¦**Le mot de la fin**\n'],
    ['speech', '🎤', 'Speech¦Discours', 'Open, three points, close¦Ouvrir, trois points, conclure', '**Open with a story**¦**Ouvrir par une histoire**\n\n1. \n2. \n3. \n\n**The one thing to remember**¦**La seule chose à retenir**\n'],
    ['devotion', '🕊️', 'Scripture and reflection¦Écriture et réflexion', 'The verse, what it says to me¦Le verset, ce qu’il me dit', '**Verse**¦**Verset**\n> \n\n**What it says**¦**Ce qu’il dit**\n\n**What it asks of me**¦**Ce qu’il me demande**\n\n**Prayer**¦**Prière**\n'],
    ['workout', '💪', 'Workout¦Entraînement', 'Sets, weight, how it felt¦Séries, poids, ressenti', '| Exercise | Sets | Weight |¦| Exercice | Séries | Poids |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n**How it felt**¦**Ressenti**\n'],
  ],
}

const weekOf = (date: Date) => { const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())); day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7)); return Math.ceil(((day.getTime() - Date.UTC(day.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7) }
export function fillIn(body: string): string {
  const now = new Date(), said = (options: Intl.DateTimeFormatOptions) => now.toLocaleString(uiLocale(), options)
  const day = said({ weekday: 'long', day: 'numeric', month: 'long' })
  return body.replace(/\{date\}/g, said({ day: 'numeric', month: 'long', year: 'numeric' })).replace(/\{time\}/g, said({ hour: '2-digit', minute: '2-digit' }))
    .replace(/\{week\}/g, String(weekOf(now))).replace(/\{weekday\}/g, day[0].toUpperCase() + day.slice(1)).replace(/\{day\}/g, dayKey(now))
}
export type Template = { id: string; icon: string; name: string; about: string; group: string; body: string; own?: boolean }
// A line of a list, a table or a box goes on from the one before it; anything else starts a paragraph of its own.
const goesOn = (line: string, before: string) => ['- ', '> ', '| '].some(start => line.startsWith(start) && before.startsWith(start)) || (/^\d+\. /.test(line) && /^\d+\. /.test(before))
const spaced = (body: string) => {
  let code = false
  return body.split('\n').map(half).reduce((out, line, i, all) => {
    const was = code
    if (line.startsWith('```')) code = !code
    return i === 0 ? line : `${out}${was || goesOn(line, all[i - 1]) || !line || !all[i - 1] ? '\n' : '\n\n'}${line}`
  }, '')
}
type Own = { id: string; icon: string; name: string; body: string }
export function templates(): Template[] {
  const own = getPref<Own[]>('own-templates', []).map(template => ({ ...template, about: '', group: uiLanguage() === 'fr' ? 'Les vôtres' : 'Yours', own: true }))
  return [...own, ...Object.entries(GROUPS).flatMap(([group, list]) => list.map(([id, icon, name, about, body]) => ({ id, icon, name: half(name), about: half(about), group: half(group), body: spaced(body) })))]
}
export const keepTemplate = (name: string, body: string, icon = '⭐') => setPref('own-templates', [...getPref<Own[]>('own-templates', []), { id: `own-${Date.now().toString(36)}`, name, icon, body }])
export const dropTemplate = (id: string) => setPref('own-templates', getPref<Own[]>('own-templates', []).filter(own => own.id !== id))

// ── How a day felt ──
export const MOODS: { face: string; name: [string, string]; colour: string }[] = [
  { face: '😞', name: ['Rough', 'Difficile'], colour: '#8b8fc7' },
  { face: '😕', name: ['Low', 'Bas'], colour: '#7fb0d6' },
  { face: '😐', name: ['Okay', 'Ça va'], colour: '#c9c3b3' },
  { face: '🙂', name: ['Good', 'Bien'], colour: '#8fcf9a' },
  { face: '😄', name: ['Great', 'Super'], colour: '#f5c451' },
]
export const FEELINGS: [string, string][] = [
  ['calm', 'calme'], ['grateful', 'reconnaissance'], ['hopeful', 'espoir'], ['proud', 'fierté'], ['loved', 'amour'], ['curious', 'curiosité'], ['excited', 'enthousiasme'], ['rested', 'repos'], ['focused', 'concentration'], ['playful', 'jeu'],
  ['tired', 'fatigue'], ['anxious', 'anxiété'], ['stressed', 'stress'], ['sad', 'tristesse'], ['lonely', 'solitude'], ['angry', 'colère'], ['bored', 'ennui'], ['overwhelmed', 'débordement'], ['nostalgic', 'nostalgie'], ['confused', 'confusion'],
]
export const inWords = ([en, fr]: readonly [string, string]) => (uiLanguage() === 'fr' ? fr : en)

// ── Something to write about ──
// By the hour and by how one feels. The story starters are from Freedom to Write's Open Prompts (CC0); the rest are Sidepage's own.
type When = 'morning' | 'day' | 'evening' | 'low' | 'high' | 'story' | 'reading'
export const PROMPTS: Record<When, [string, string][]> = {
  morning: [
    ['What would make today a good day?', 'Qu’est-ce qui ferait de ce jour un bon jour ?'],
    ['What is the first thing on your mind?', 'Quelle est la première chose qui vous vient ?'],
    ['Which one thing, once done, makes the rest easier?', 'Quelle chose, une fois faite, facilite tout le reste ?'],
    ['How did you sleep, and what does your body ask for?', 'Comment avez-vous dormi, et que demande votre corps ?'],
    ['Who could you make smile today?', 'Qui pourriez-vous faire sourire aujourd’hui ?'],
    ['What are you looking forward to?', 'Qu’attendez-vous avec plaisir ?'],
    ['What will you not do today?', 'Que ne ferez-vous pas aujourd’hui ?'],
    ['Describe the light where you are.', 'Décrivez la lumière, là où vous êtes.'],
    ['What did you dream of?', 'De quoi avez-vous rêvé ?'],
    ['If today had a title, what would it be?', 'Si ce jour avait un titre, lequel ?'],
  ],
  day: [
    ['What are you in the middle of?', 'Au milieu de quoi êtes-vous ?'],
    ['What have you been putting off, and why?', 'Que remettez-vous à plus tard, et pourquoi ?'],
    ['What did you just learn?', 'Que venez-vous d’apprendre ?'],
    ['What question will not leave you alone?', 'Quelle question ne vous lâche pas ?'],
    ['What would you do with a free afternoon?', 'Que feriez-vous d’un après-midi libre ?'],
    ['Write down an idea, however small.', 'Notez une idée, même toute petite.'],
    ['What surprised you today?', 'Qu’est-ce qui vous a surpris aujourd’hui ?'],
    ['Who have you not spoken to in a while?', 'À qui n’avez-vous pas parlé depuis longtemps ?'],
    ['What are you getting better at?', 'En quoi progressez-vous ?'],
    ['Describe what you can hear.', 'Décrivez ce que vous entendez.'],
    ['What would you tell yourself a year ago?', 'Que diriez-vous à celui ou celle d’il y a un an ?'],
    ['What is worth remembering from this week?', 'Que retenir de cette semaine ?'],
  ],
  evening: [
    ['What was the best moment of today?', 'Quel a été le meilleur moment du jour ?'],
    ['What can you put down now?', 'Que pouvez-vous déposer maintenant ?'],
    ['What went better than expected?', 'Qu’est-ce qui s’est mieux passé que prévu ?'],
    ['Who helped you today?', 'Qui vous a aidé aujourd’hui ?'],
    ['What would you do again tomorrow?', 'Que referiez-vous demain ?'],
    ['Name three small good things.', 'Nommez trois petites bonnes choses.'],
    ['What did you notice that others missed?', 'Qu’avez-vous remarqué que d’autres ont manqué ?'],
    ['What is one thing for tomorrow to carry?', 'Quelle chose confier à demain ?'],
    ['How did you change today, even a little?', 'En quoi avez-vous changé, même un peu ?'],
    ['What made you laugh?', 'Qu’est-ce qui vous a fait rire ?'],
  ],
  low: [
    ['What is the heaviest thing right now? Just name it.', 'Qu’est-ce qui pèse le plus ? Nommez-le, simplement.'],
    ['What would you say to a friend who felt this way?', 'Que diriez-vous à un ami qui se sentirait ainsi ?'],
    ['What do you need that you have not asked for?', 'De quoi avez-vous besoin sans l’avoir demandé ?'],
    ['When did you last feel lighter? What was there?', 'Quand vous êtes-vous senti plus léger ? Qu’y avait-il ?'],
    ['What is one kind thing you could do for yourself today?', 'Quel geste tendre pourriez-vous avoir pour vous ?'],
    ['Where in your body do you feel it?', 'Où le sentez-vous dans votre corps ?'],
    ['What is still true, even today?', 'Qu’est-ce qui reste vrai, même aujourd’hui ?'],
    ['You do not have to fix it. What does it look like?', 'Rien à réparer. À quoi cela ressemble-t-il ?'],
  ],
  high: [
    ['What made this happen? Keep the recipe.', 'Qu’est-ce qui a permis cela ? Gardez la recette.'],
    ['Who would you like to share this with?', 'Avec qui aimeriez-vous partager cela ?'],
    ['Describe it so well you can come back to it.', 'Décrivez-le assez bien pour pouvoir y revenir.'],
    ['What does this make you want to try?', 'Qu’avez-vous envie d’essayer, maintenant ?'],
    ['What are you proud of, honestly?', 'De quoi êtes-vous fier, honnêtement ?'],
    ['What did you do that made room for this?', 'Qu’avez-vous fait pour laisser place à cela ?'],
  ],
  story: [
    ['Your character wakes up in a world where nobody seems to know them, but everything else is the same.', 'Votre personnage se réveille dans un monde où personne ne semble le connaître, mais où tout le reste est pareil.'],
    ['A frantic person runs up to your character, gives them a key, tells them to keep it safe, and then collapses.', 'Une personne affolée court vers votre personnage, lui donne une clé, lui dit de la garder, puis s’effondre.'],
    ['Your character is stuck inside an elevator with someone they hate.', 'Votre personnage est coincé dans un ascenseur avec quelqu’un qu’il déteste.'],
    ['Your character accidentally breaks an invaluable item while a guest in someone else’s house.', 'Invité chez quelqu’un, votre personnage casse par accident un objet inestimable.'],
    ['Your character owns a clock shop next to a crime scene.', 'Votre personnage tient une horlogerie à côté d’une scène de crime.'],
    ['Your character passes through a door. The door locks behind them; they must find another exit.', 'Votre personnage franchit une porte. Elle se verrouille derrière lui ; il doit trouver une autre issue.'],
    ['A history class on what are now current events, but with all the facts wrong.', 'Un cours d’histoire sur notre actualité, mais où tous les faits sont faux.'],
    ['A student gets a note clearly meant for someone else, which reveals a terrible secret.', 'Un élève reçoit un mot destiné à un autre, qui révèle un terrible secret.'],
  ],
  reading: [
    ['What would you ask the author?', 'Que demanderiez-vous à l’auteur ?'],
    ['Which line would you read aloud to someone?', 'Quelle phrase liriez-vous à voix haute à quelqu’un ?'],
    ['What does this remind you of?', 'Qu’est-ce que cela vous rappelle ?'],
    ['What do you disagree with here?', 'Avec quoi n’êtes-vous pas d’accord ?'],
    ['Say the last page in one sentence.', 'Résumez la dernière page en une phrase.'],
    ['What will you use from this?', 'Que garderez-vous d’utile ?'],
  ],
}
export const partOfDay = (hour = new Date().getHours()): 'morning' | 'day' | 'evening' => (hour >= 4 && hour < 12 ? 'morning' : hour < 18 && hour >= 12 ? 'day' : 'evening')
export function promptFor(mood?: number, turn = 0): string {
  const list = mood !== undefined && mood <= 1 ? PROMPTS.low : mood === 4 ? PROMPTS.high : PROMPTS[partOfDay()]
  return inWords(list[(Math.floor(Date.now() / 86_400_000) + turn) % list.length])
}

// ── A light to write in ──
// A colour in the air round the page, and a sound if wanted (the sounds are the app's own, made on the device).
export const AIRS: { id: string; icon: string; name: [string, string]; sound?: string }[] = [
  { id: 'none', icon: '◻️', name: ['Plain', 'Uni'] },
  { id: 'dawn', icon: '🌅', name: ['Dawn', 'Aube'] },
  { id: 'meadow', icon: '🌿', name: ['Meadow', 'Prairie'] },
  { id: 'sea', icon: '🌊', name: ['Seaside', 'Bord de mer'], sound: 'ocean' },
  { id: 'rain', icon: '🌧️', name: ['Rainy window', 'Fenêtre sous la pluie'], sound: 'rain' },
  { id: 'cafe', icon: '☕', name: ['Quiet café', 'Café tranquille'], sound: 'brown' },
  { id: 'dusk', icon: '🌇', name: ['Dusk', 'Crépuscule'] },
  { id: 'fire', icon: '🕯️', name: ['Candlelight', 'À la bougie'], sound: 'fire' },
  { id: 'night', icon: '🌌', name: ['Night sky', 'Ciel de nuit'], sound: 'brown' },
  { id: 'blossom', icon: '🌸', name: ['Blossom', 'Fleurs'] },
]

// The colours a note can have, as sticky notes do.
export const NOTE_COLOURS = ['coral', 'peach', 'sand', 'mint', 'sage', 'sky', 'periwinkle', 'lilac', 'rose', 'stone'] as const
