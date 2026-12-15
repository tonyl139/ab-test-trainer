# A/B Trainer

Learn lessons 3–5 of Udacity's free *A/B Testing* course by Google as short flashcards and quizzes. Made for iPhone: open in Safari, then Share → Add to Home Screen. Works offline.

- 15 units of 4–6 cards (83 cards), checked against the lesson transcripts. Each unit starts with a 4-choice quiz; a wrong answer names the right one and teaches the card on the spot (with a diagram for the stats cards), then asks again. Only unlearnt cards are quizzed. "Browse this unit's cards" on the done screen flips through cards with Back/Next.
- Progress bar, XP, stars per unit, day streak.
- Missed cards come back; learnt cards return on a spaced schedule (1, 3, 7, 16, 35 days) in Review.
- Progress is saved on the phone (localStorage). Closing mid-unit saves your place.

Content: `data/cards.js`. Release: bump `VERSION` in `sw.js`.
