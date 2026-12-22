import { StreamLayer, distant, whiteNoise, brownNoise, thetaDrone } from './audio.js';

// Pinned to a commit so the files can't change or disappear under us.
const MOODIST = 'https://cdn.jsdelivr.net/gh/remvze/moodist@11c0be2200116a3635880d600fd6953899cc51a3/public/sounds/';
const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/';

const stream = (...urls) => (out, onFailed) => new StreamLayer(out, urls, onFailed);

// `boost` evens out loudness: the source recordings differ by up to 20x.
// `global` sounds keep playing when the preset changes.
export const SOUNDS = [
    { id: 'frogs', icon: '🐸', name: 'Frogs', boost: 2, create: stream(`${MOODIST}animals/frog.mp3`) },
    { id: 'birds', icon: '🐦', name: 'Birds', boost: 1.2, create: stream(`${MOODIST}animals/birds.mp3`) },
    { id: 'seagulls', icon: '🕊️', name: 'Seagulls', boost: 2.3, create: stream(`${MOODIST}animals/seagulls.mp3`) },
    { id: 'dogs', icon: '🐕', name: 'Distant dogs', boost: 0.5, create: distant(stream(`${MOODIST}animals/dog-barking.mp3`)) },
    { id: 'crickets', icon: '🦗', name: 'Crickets', boost: 12, create: stream(`${MOODIST}animals/crickets.mp3`) },
    { id: 'owl', icon: '🦉', name: 'Owl', boost: 5, create: stream(`${MOODIST}animals/owl.mp3`) },
    { id: 'wolf', icon: '🐺', name: 'Wolf', boost: 1.3, create: stream(`${MOODIST}animals/wolf.mp3`) },
    { id: 'waves', icon: '🌊', name: 'Waves', boost: 5, create: stream(`${MOODIST}nature/waves.mp3`) },
    { id: 'river', icon: '🏞️', name: 'River', boost: 2.5, create: stream(`${MOODIST}nature/river.mp3`) },
    { id: 'wind-in-trees', icon: '🌳', name: 'Wind in trees', boost: 1, create: stream(`${MOODIST}nature/wind-in-trees.mp3`) },
    { id: 'rain', icon: '🌧️', name: 'Rain', boost: 4, create: stream(`${MOODIST}rain/light-rain.mp3`) },
    { id: 'thunder', icon: '⛈️', name: 'Thunder', boost: 1.5, create: stream(`${MOODIST}rain/thunder.mp3`) },
    { id: 'white-noise', icon: '⚪', name: 'White noise', boost: 0.35, create: whiteNoise },
    { id: 'brown-noise', icon: '🟤', name: 'Brown noise', boost: 0.5, create: brownNoise },
    { id: 'fireplace', icon: '🔥', name: 'Fireplace', boost: 5, create: stream(`${MOODIST}nature/campfire.mp3`) },
    { id: 'wind-chimes', icon: '🎐', name: 'Wind chimes', boost: 2.5, create: stream(`${MOODIST}things/wind-chimes.mp3`) },
    { id: 'theta', icon: '🧘', name: 'Theta waves', boost: 0.35, create: thetaDrone },
    {
        id: 'lofi',
        icon: '🎧',
        name: 'Lofi',
        global: true,
        boost: 1,
        create: stream(
            `${COMMONS}6/69/Lo-fi_by_PetroVenus.mp3`,
            `${COMMONS}transcoded/5/57/Kuromaru_ft_.hereafter_-_%E2%80%99laxin_%28Lo_Fi_Background_Music%29.ogg/Kuromaru_ft_.hereafter_-_%E2%80%99laxin_%28Lo_Fi_Background_Music%29.ogg.mp3`,
        ),
    },
    {
        id: 'piano',
        icon: '🎹',
        name: 'Piano',
        global: true,
        boost: 0.8,
        create: stream(
            `${COMMONS}2/2a/Gymnopedie_No._1_%28ISRC_USUAN1100787%29.mp3`,
            `${COMMONS}2/20/Gymnopedie_No._2_%28ISRC_USUAN1100786%29.mp3`,
            `${COMMONS}1/18/Gymnopedie_No._3_%28ISRC_USUAN1100785%29.mp3`,
        ),
    },
];
