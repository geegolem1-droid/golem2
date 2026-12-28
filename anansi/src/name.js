// Its name, and the one it had from 1.x to 3.0.0. It is shown and spoken as Athena, and it answers to both.
// Inside, the old name stays where the person's things hang on it: the data folder (Windows' own key for the saved API keys
// is in there), the program folder and Anansi.exe, the start-up entry and the space in Supermemory. On some computers
// there is still a folder called Athena from long ago, so taking that name for the data would mix two programs up.
const NAME = 'Athena';
const BEFORE = 'Anansi';
// The call in front of typed words: "Athena, ", "hey Anansi ".
const CALL = '(?:(?:hey|hi|ok|okay)[\\s,]+)?(?:athena|anansi)\\b[\\s,:]*';
const FRONT = new RegExp(`^(?:please\\s+)?${CALL}(?:please\\s+)?|^please\\s+`, 'i');
const withoutCall = (text) => String(text).trim().replace(FRONT, '');

// ---------- How it is written down when it was said ----------
// Sources of patterns, to be put into longer ones. Athena: "Athena", "a Thena", "Athina", "uh theena". Anansi: "Ananzee", "an Ansi".
const ATHENA = '(?:(?:[aeu]h?|the)[\\s-]?)?th(?:ee|ei|ea|e|i|y)n+(?:ah|uh|a)|athene';
const ANANSI = 'an?[\\s-]?n+[ao]n[csz]+(?:ie|ee|ey|i|y|e)|an[\\s-]ans[iy]';
const SAID = `(?:${ATHENA}|${ANANSI})`;
// The same, a little looser, for "stop" and "go to sleep", where little else can be meant.
const SAID_ROUGHLY = `(?:${ATHENA}|athens|a[\\s-]?tina|an?\\s?n+[ao]n[csz]\\w*)`;
// The goddess, in class and in books, is not this program. Not with a comma behind the name: "Athena, was it raining?"
const GODDESS = /\bathena(?:['\u2019]s\s+(?:temple|statue|shield|owl|olive|birth|children|daughter|son|wisdom|gift|cabin|myth|story|role|birthday)|\s+(?:was|were|had|parthenos|nike|is\s+(?:the|a|an|one|also|often|known|born)\b|(?:and|or)\s+(?:zeus|poseidon|ares|hera|hermes|artemis|odysseus|arachne|aphrodite|athens|medusa|perseus|percy|annabeth)))\b|\b(?:goddess|greek|temple of|statue of|myth of|daughter of|children of)\s+(?:\w+\s+)?athena\b/i;
module.exports = { NAME, BEFORE, CALL, withoutCall, ATHENA, ANANSI, SAID, SAID_ROUGHLY, GODDESS };
