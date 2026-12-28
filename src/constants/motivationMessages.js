export const MOTIVATION_CATEGORY_LABELS = {
  discipline: 'Discipline',
  consistency: 'Consistency',
  mental_wellbeing: 'Mental well-being',
  appreciation: 'Appreciation',
  confidence: 'Confidence',
  recovery: 'Recovery',
  encouragement: 'Encouragement',
};

export const MOTIVATION_CATEGORIES = Object.keys(MOTIVATION_CATEGORY_LABELS);

export const MOTIVATION_MESSAGES = [
  // Discipline
  { id: 'discipline-01', category: 'discipline', text: 'Motivation comes and goes. Small consistent actions matter.' },
  { id: 'discipline-02', category: 'discipline', text: 'Showing up is a skill. Every session is practice.' },
  { id: 'discipline-03', category: 'discipline', text: "You don't need a perfect day to make progress. You just need a start." },
  { id: 'discipline-04', category: 'discipline', text: 'The habit is built one choice at a time. Keep choosing yourself.' },
  { id: 'discipline-05', category: 'discipline', text: "Discipline is quieter than motivation. It's the steady work you keep doing." },
  { id: 'discipline-06', category: 'discipline', text: 'Every time you begin, you make the next beginning a little easier.' },
  { id: 'discipline-07', category: 'discipline', text: 'A short session still counts. Consistency grows from small steps.' },
  { id: 'discipline-08', category: 'discipline', text: 'You are building a routine that works for real life, not just ideal days.' },

  // Consistency
  { id: 'consistency-01', category: 'consistency', text: 'Small efforts, repeated often, add up to something meaningful.' },
  { id: 'consistency-02', category: 'consistency', text: 'One session is a step. Many sessions become a path.' },
  { id: 'consistency-03', category: 'consistency', text: "You're proving to yourself that you can keep going." },
  { id: 'consistency-04', category: 'consistency', text: "Progress loves repetition. You've been putting in the reps." },
  { id: 'consistency-05', category: 'consistency', text: "Each workout you log is another vote for the person you're becoming." },
  { id: 'consistency-06', category: 'consistency', text: "You don't have to be extreme. You just have to keep returning." },
  { id: 'consistency-07', category: 'consistency', text: 'Look back at how far your steady effort has brought you.' },
  { id: 'consistency-08', category: 'consistency', text: 'Showing up again and again is a quiet kind of strength.' },

  // Mental well-being
  { id: 'mental_wellbeing-01', category: 'mental_wellbeing', text: 'Taking care of your body is also taking care of your mind.' },
  { id: 'mental_wellbeing-02', category: 'mental_wellbeing', text: 'Movement can be a way to check in with yourself and clear some space.' },
  { id: 'mental_wellbeing-03', category: 'mental_wellbeing', text: 'Fitness is one part of caring for yourself, not the whole picture.' },
  { id: 'mental_wellbeing-04', category: 'mental_wellbeing', text: 'Your well-being matters more than any single workout number.' },
  { id: 'mental_wellbeing-05', category: 'mental_wellbeing', text: 'Be as kind to yourself on hard days as you are on strong days.' },
  { id: 'mental_wellbeing-06', category: 'mental_wellbeing', text: 'A few minutes of movement can be a way to reconnect with how you feel.' },
  { id: 'mental_wellbeing-07', category: 'mental_wellbeing', text: 'Your health is bigger than the weight on the bar.' },
  { id: 'mental_wellbeing-08', category: 'mental_wellbeing', text: 'Rest, movement, and kindness toward yourself all belong in the same routine.' },

  // Appreciation
  { id: 'appreciation-01', category: 'appreciation', text: "You showed up for yourself today. That's worth celebrating." },
  { id: 'appreciation-02', category: 'appreciation', text: "Today's workout deserves a little celebration." },
  { id: 'appreciation-03', category: 'appreciation', text: 'You did well today. Be proud of the effort you gave.' },
  { id: 'appreciation-04', category: 'appreciation', text: 'Another session completed. You made time for your health.' },
  { id: 'appreciation-05', category: 'appreciation', text: "It's not just about the weights. You're making time for yourself." },
  { id: 'appreciation-06', category: 'appreciation', text: 'Thank you for taking care of yourself today.' },
  { id: 'appreciation-07', category: 'appreciation', text: 'Your effort today mattered. Well done.' },
  { id: 'appreciation-08', category: 'appreciation', text: 'You gave yourself something valuable today: time to move.' },

  // Confidence
  { id: 'confidence-01', category: 'confidence', text: 'Patience with yourself is part of getting stronger.' },
  { id: 'confidence-02', category: 'confidence', text: 'Compare your progress to who you were yesterday, not to anyone else.' },
  { id: 'confidence-03', category: 'confidence', text: 'You know more about your body and your effort than you did before.' },
  { id: 'confidence-04', category: 'confidence', text: 'Trust the process. Your pace is the right pace.' },
  { id: 'confidence-05', category: 'confidence', text: "You've handled hard sessions before. You can handle the next step too." },
  { id: 'confidence-06', category: 'confidence', text: 'Confidence is built through evidence. Every session adds a little proof.' },
  { id: 'confidence-07', category: 'confidence', text: 'Be proud of your effort, not just your results.' },
  { id: 'confidence-08', category: 'confidence', text: 'You are capable of more than a single tough day suggests.' },

  // Recovery
  { id: 'recovery-01', category: 'recovery', text: 'Rest is part of progress. Give yourself time to recover.' },
  { id: 'recovery-02', category: 'recovery', text: 'Recovery days are training days for your body. Let them do their work.' },
  { id: 'recovery-03', category: 'recovery', text: 'Taking a rest day is a healthy choice, not a missed step.' },
  { id: 'recovery-04', category: 'recovery', text: 'Your body adapts when you give it room to breathe and recover.' },
  { id: 'recovery-05', category: 'recovery', text: 'Soreness and tiredness are signals to listen to, not failures.' },
  { id: 'recovery-06', category: 'recovery', text: 'A slower day can still be a meaningful part of your routine.' },
  { id: 'recovery-07', category: 'recovery', text: "Rest without guilt. You're still moving toward your goals." },
  { id: 'recovery-08', category: 'recovery', text: "Recovery isn't a break from progress. It's part of it." },

  // Encouragement
  { id: 'encouragement-01', category: 'encouragement', text: "Missed a session? That's okay. You can start again when you're ready." },
  { id: 'encouragement-02', category: 'encouragement', text: 'A new day, a new opportunity. Take care of your body today.' },
  { id: 'encouragement-03', category: 'encouragement', text: 'Make some time for yourself today. Every session counts.' },
  { id: 'encouragement-04', category: 'encouragement', text: "You don't have to make up for lost time. Just take the next small step." },
  { id: 'encouragement-05', category: 'encouragement', text: "Starting again is always allowed. There's no penalty for beginning here." },
  { id: 'encouragement-06', category: 'encouragement', text: 'Do what feels manageable today. Something is better than nothing.' },
  { id: 'encouragement-07', category: 'encouragement', text: 'Your routine can flex around your life. Keep it gentle and sustainable.' },
  { id: 'encouragement-08', category: 'encouragement', text: 'No guilt, no pressure. Just an open door whenever you want to move.' },
];

export const APPRECIATION_MESSAGES = MOTIVATION_MESSAGES.filter(
  (message) => message.category === 'appreciation',
);
