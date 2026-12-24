// The Scores box: sums, split pots, one hand only.
import { scoresHtml } from '../../dave/ui/scores.js';
import { check, done } from '../helpers.js';
const html = (h, chips = 500) => scoresHtml(h, chips, id => id);
check(/No hands yet/.test(html([])), 'empty');
const t = html([{ game: 'baseball', change: 40, winner: 'You' }, { game: 'elevator', change: -15, winner: 'Sam and Betty' }, { game: 'no-peek', change: -5, winner: 'You and Sam' }]);
check(/you won <b>2<\/b>/.test(t) && /up 20/.test(t) && /data-line="0,40,25,20"/.test(t), 'three hands add up');
check(/<span>Sam<\/span><b>2</.test(t) && /<span>Betty<\/span><b>1</.test(t), 'a split pot counts for both');
check(/over 1 hand,/.test(html([{ game: 'baseball', change: 0, winner: 'Sam' }])) && !/NaN|undefined/.test(html([{ game: 'baseball', change: 0, winner: 'Sam' }])), 'one hand, nothing won');
done('Scores');
