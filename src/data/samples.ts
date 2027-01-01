import type { SampleDocument } from '../types';

export const SAMPLE_DOCUMENTS: SampleDocument[] = [
  {
    id: 'quiet-mechanics-of-voice',
    title: 'The Quiet Mechanics of Listening to a Web Page',
    author: 'Elena Okafor',
    category: 'Essay',
    sourceLabel: 'Reading Notes',
    body: `Most of us read thousands of words every day on backlit glass, yet our eyes tire long before our minds do. Long technical essays, research summaries, and morning newsletters compete for the same narrow pool of visual attention. When a browser reads a page aloud with natural rhythm, that burden shifts effortlessly to the ear.

What makes a synthetic voice pleasant for twenty minutes instead of irritating after twenty seconds? Surprisingly, it is rarely dramatic emotion. The difference lives in tiny micro-pauses after commas, gentle downward inflection at the end of a declarative sentence, and consistent pacing across unfamiliar names and numbers. When you bump the reading speed up to 1.5x or 1.75x, a well-tuned voice keeps every consonant crisp without sounding rushed or breathless.

Modern browsers already ship with remarkably capable speech engines at zero cost. On Chrome, Edge, macOS, and Windows, built-in neural and enhanced voices run locally or through free system services. Paired with calm sentence highlighting and a single keyboard shortcut, any long-form article turns into an effortless audio companion during a commute, a coffee break, or a late-evening review.`,
  },
  {
    id: 'designing-calm-software',
    title: 'Why Calm Reading Tools Stay Out of the Way',
    author: 'Martin Lindholm',
    category: 'Design',
    sourceLabel: 'Field Guide',
    body: `A good reading toolbar behaves like a bookmark rather than a dashboard. It appears when you press play, anchors softly at the top or bottom edge of the viewport, and never rearranges the article you were trying to focus on. Every extra flashing badge or floating popup breaks the very concentration the tool promised to protect.

In practice, listeners reach for only four controls ninety percent of the time: play and pause, skip back a sentence when a thought wanders, nudge the playback speed slightly faster or slower, and pick a voice that feels comfortable for the language on screen. Everything else—pitch tuning, highlight hue, auto-scrolling, and pause length—belongs one calm click away inside a clean preferences drawer.

Keyboard shortcuts elevate a browser extension from convenient to indispensable. Pressing Space to pause, Left and Right arrows to jump between sentences, and Up or Down to fine-tune speed means you never have to hunt for a tiny icon while leaning back from your desk. That quiet predictability is what keeps a tool installed for years.`,
  },
  {
    id: 'lighthouse-in-october',
    title: 'Three Miles Past the Breakwater',
    author: 'Hannah Sato',
    category: 'Fiction',
    sourceLabel: 'Short Story',
    body: `By four in the afternoon, the fog had erased the outer buoys and turned the harbor into a sheet of hammered pewter. Nora folded her chart against the wheelhouse glass, checking the pencil marks Dr. Mercer had left there the previous autumn. Between the ferry wake and the rising tide, she had roughly twenty minutes to reach the landing before dusk settled completely.

"Do you still hear the bell?" asked Tom from the doorway, wrapping both hands around a chipped enamel mug.

She killed the engine for three heartbeats. At first there was only the quiet slap of water against the hull and the creak of a loose rigging line. Then, faint and remarkably steady, a single iron note drifted in across the gray channel. Nora smiled, nudged the throttle forward, and let the sound guide them home.`,
  },
  {
    id: 'speed-comprehension-brief',
    title: 'Practical Guide to Adjustable Reading Speeds',
    author: 'David Kowalski',
    category: 'Reference',
    sourceLabel: 'Briefing',
    body: `Conversational speech averages roughly 150 words per minute. That cadence feels warm for fiction, poetry, and reflective essays where atmosphere matters as much as information. However, when skimming documentation, meeting notes, or news briefs, most experienced listeners find 1.25x to 1.6x significantly easier to stay focused on because it leaves less room for daydreaming.

For technical material—such as legal clauses, API references, or academic abstracts—dropping temporarily to 0.9x or 1.0x gives working memory time to unpack dense terms like "amortization" or "idempotency." Using subtle sentence-and-word highlighting lets your eyes drift back onto the exact clause whenever a number or citation needs closer verification.

Try stepping your speed up gradually by 0.1x over a few days rather than jumping straight to 2.0x. The brain adapts quickly to compressed timing when the underlying voice stays articulate and free of artificial clipping.`,
  },
];
