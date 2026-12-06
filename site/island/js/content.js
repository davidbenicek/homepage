// What each place shows. soon:true adds the COMING SOON stamp; l = [left, right] rows; html = rich sections below the intro.
const a = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text} ↗</a>`;
const sec = (title, meta, body) => `<section><h3>${title}${meta ? `<span>${meta}</span>` : ''}</h3>${body}</section>`;
const ul = items => `<ul class="dots">${items.map(i => `<li>${i}</li>`).join('')}</ul>`;

export const CONTENT = {
  cv: {
    t:'CV',
    p:'Engineering manager with ~10 years building products used by tens of millions of people every month. Czech, living in Zürich.',
    html:
      `<p class="cta"><a class="btn" href="island/cv/David-Benicek-CV.pdf" download>⬇ Download CV (PDF)</a></p>` +
      sec('Work', '', ul([
        '<b>On</b> — Senior Lead, Engineering Manager (2027 → now)',
        '<b>Smallpdf</b> — Senior Engineer → PM for Growth → Engineering Manager (2021–2026)',
        '<b>Skyscanner</b> — Software Engineer (2016–2021)',
      ])) +
      sec('Education', '', ul([
        '<b>MSc Advanced Software Engineering & Management</b> — King’s College London, 2018. First class with distinction.',
        '<b>BSc Computing Science with Business & Management</b> — University of Glasgow, 2017. First class with distinction.',
        'Year abroad at the Chinese University of Hong Kong, summer school at Fudan University in Shanghai.',
      ])) +
      sec('Giving back', '', ul([
        '<b>Powercoders</b> coach (2021–2025) — coding bootcamp for refugees.',
        '<b>AllWomen.tech</b> × Skyscanner coordinator — secured 8 scholarships.',
        'Fundraised for science labs and a girls’ hostel at a secondary school in Kenya.',
      ])) +
      sec('Languages', '', '<p>English & Czech (native) · German (advanced) · Spanish (intermediate) · Mandarin (used to be intermediate)</p>') +
      sec('Off the clock', '', ul([
        '70+ countries visited, lived in 7.',
        'Climbed Damavand (5,609 m), surfed on Easter Island, been to Bhutan and North Korea.',
        'Vice-captain of junior Swiss national rugby teams. These days: rugby, padel, skiing, ice hockey and F1.',
      ])),
  },
  work: {
    t:'Work experience',
    p:'Ten years of growing products at scale — first as an engineer, now leading teams.',
    html:
      sec('On', 'Zürich · Jan 2027 → now',
        '<p>Senior Lead — Engineering Manager at the Swiss running brand.</p>') +
      sec('Smallpdf', 'Zürich · 2021 → Nov 2026',
        '<p>Engineering Manager for PDF tools used by 50M+ people a month. Joined as a senior engineer, spent 1.5 years as product manager for growth, then led the Core Product and Growth teams.</p>' +
        ul([
          'Hired 12+ engineers; teams of up to 14 across engineering, product and design.',
          'Ran 60+ A/B tests — doubled trial starts in a quarter and grew Teams revenue 42%.',
          'Kicked off Smallpdf 2.0 and 10×’d installs of the Chrome extension and Google Drive app.',
        ])) +
      sec('Skyscanner', 'Glasgow · London · Barcelona · 2016 → 2021',
        '<p>Software engineer on the travel search used by 100M+ people a month, through the growth from 400 to 1,200+ people.</p>' +
        ul([
          'Built award-winning native ads worth $50M+ a year, including the record-breaking “Itinerary Plus” format.',
          'Moved the ads front end to React and made flight results work with screen readers.',
        ])) +
      sec('Toolbox', '', '<p>TypeScript, React, Node, Next.js, Python, Java · AWS · Postgres, MongoDB, Redis · lots of experiments</p>'),
  },
  quiz: {
    t:'quizquiz.co',
    p:'Pub quiz nights made easy — you bring the questions, it handles the rest.',
    html: ul([
      'Teams join by scanning a QR code on one phone, or play on paper. No app, no accounts.',
      'Picture and music rounds, AI-generated questions, bulk import, your own theme and logo.',
      'Made for pub hosts, office socials, charity nights, classrooms and family gatherings.',
    ]) + `<p class="cta">${a('https://quizquiz.co', 'Host a quiz on quizquiz.co')}</p>`,
  },
  pace: {
    t:'Race Pace Time',
    p:'A no-nonsense running pace calculator.',
    html: ul([
      'Pick a distance — 5K, 10K, half or full marathon — and set any two of pace and time; it works out the third.',
      'Kilometres or miles, plus a link to share your race plan.',
    ]) + `<p class="cta">${a('https://www.racepacetime.com/', 'Plan your race on racepacetime.com')}</p>`,
  },
  bin: {
    t:'BeenThere.World',
    p:'Where have you been? Colour in your world map.',
    html: ul([
      'Tap a country to mark it as visited, lived in, booked or on the wishlist.',
      'One link to share your whole map with friends.',
    ]) + `<p class="cta">${a('https://beenthere.world', 'Map your travels on BeenThere.World')}</p>`,
  },
  sorta: {
    t:'SortaFluent',
    p:'A grammar helper for when you’re sorta fluent — on the web and as a Chrome extension.',
    html: ul([
      'Corrects your text and explains the grammar rule behind every fix, so you learn instead of relying on it.',
      'Works in 30+ languages — yes, including Swiss German.',
      'The Chrome extension checks your writing right where you type it.',
    ]) + `<p class="cta">${a('https://www.sortafluent.com/', 'Try SortaFluent')}</p>`,
  },
  langs: {
    t:'Languages',
    p:'Five and counting (sort of).',
    l:[['English', 'native'], ['Czech', 'native'], ['German (also Swiss German)', 'pretty good'],
       ['Spanish', 'pretty good, somewhat rusty'], ['Mandarin', 'used to be intermediate, forgotten a lot']],
  },
  edu: {
    t:'Education',
    p:'I got my bachelor’s from the University of Glasgow and my master’s from King’s College London, and did two study abroads: at the Chinese University of Hong Kong and at Fudan University in Shanghai.',
    goto:{ id:'cv', label:'▶ See more in my CV' },
  },
  blog: { soon:true, t:'Blog', p:'Building quizquiz.co in public — notes, numbers and mistakes.', l:[['First post', 'soon']] },
};

// Things the avatar says when you click him (shuffled, no repeats until all are used).
export const SAYINGS = [
  "Ouch. Personal space, please.",
  "Poke me one more time. I dare you.",
  "Do you have nothing better to do?",
  "Hellooooo!",
  "Are you gonna hire me?",
  "Send me a picture of your dog, please!",
  "Boop.",
  "Ahoj! That's Czech for \"buy me a beer next time you see me\"",
  "You've been granted 9 years of good luck!",
  "I hear it's going to rain today, bring an umbrella.",
  "Look behind you 👁️👁️",
  "Try the quest up top!",
];
