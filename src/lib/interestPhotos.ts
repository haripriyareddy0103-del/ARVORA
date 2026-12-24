// Student-friendly visual photo & simple 5th-grade explanation map for every interest
export const INTEREST_PHOTOS: Record<string, string> = {
  'drawing-painting': '/src/assets/images/interest_drawing_painting_1798134910051.jpg',
  'art-creativity': '/src/assets/images/approach_art_sketching_1798133404713.jpg',
  'writing-storytelling': '/src/assets/images/interest_storytelling_books_1798134909393.jpg',
  'reading-literature': '/src/assets/images/storytelling_reading_circle_1798133406339.jpg',
  music: '/src/assets/images/interest_music_dance_1798134910805.jpg',
  'dance-performance': '/src/assets/images/interest_music_dance_1798134910805.jpg',
  sports: '/src/assets/images/interest_sports_play_1798134907934.jpg',
  photography: '/src/assets/images/hero_discovery_classroom_1798133404979.jpg',
  'nature-exploration': '/src/assets/images/interest_nature_science_1798134911215.jpg',
  communication: '/src/assets/images/parent_school_partnership_1798133407725.jpg',
  leadership: '/src/assets/images/hero_discovery_classroom_1798133404979.jpg',
  entrepreneurship: '/src/assets/images/approach_making_workshop_1798133405477.jpg',
  'making-building': '/src/assets/images/interest_making_robotics_1798134910909.jpg',
  design: '/src/assets/images/approach_making_workshop_1798133405477.jpg',
  'history-culture': '/src/assets/images/storytelling_reading_circle_1798133406339.jpg',
  'social-awareness': '/src/assets/images/parent_school_partnership_1798133407725.jpg',
  'other-interests': '/src/assets/images/interest_nature_science_1798134911215.jpg',
};

export const SIMPLE_KID_DESCRIPTIONS: Record<string, string> = {
  'drawing-painting': 'Love drawing pictures, colouring hills, birds, and painting with brushes.',
  'art-creativity': 'Enjoy making colourful crafts, collages, patterns, and creative art.',
  'writing-storytelling': 'Like making up fun stories, poems, and writing about your day.',
  'reading-literature': 'Enjoy reading storybooks, learning new words, and exploring adventures.',
  music: 'Love singing songs, clapping rhythms, drums, or playing instruments.',
  'dance-performance': 'Enjoy dancing, acting in skits, and performing with friends.',
  sports: 'Love running, cricket, football, skipping, and playing team games.',
  photography: 'Like spotting cool scenes, sunlight, and capturing moments in pictures.',
  'nature-exploration': 'Curious about trees, flowers, bugs, birds, clouds, and the outdoors.',
  communication: 'Enjoy talking with people, asking questions, and sharing clear ideas.',
  leadership: 'Like helping classmates, organizing games, and taking care of your team.',
  entrepreneurship: 'Enjoy thinking of smart ideas to make useful things and help others.',
  'making-building': 'Love building houses, toys, or gadgets from boxes, sticks, and tape.',
  design: 'Like planning neat shapes, patterns, and making everyday things look better.',
  'history-culture': 'Curious about old stories, village festivals, forts, and how people lived.',
  'social-awareness': 'Care about clean water, plants, kindness, and helping your neighbourhood.',
  'other-interests': 'Have another cool hobby or dream? Pick this and tell us all about it!',
};

export const STUDENT_PATHWAY_STEPS = [
  {
    step: 1,
    title: 'Pick What You Love',
    desc: 'Choose one or more hobbies that make you smile after school.',
  },
  {
    step: 2,
    title: 'Try a Fun Starter Activity',
    desc: 'Start small with simple guides using paper, pencils, or things at home.',
  },
  {
    step: 3,
    title: 'Practice a Little Each Week',
    desc: 'Spend 20 minutes practicing and notice what new tricks you learn.',
  },
  {
    step: 4,
    title: 'Make Your Own Project',
    desc: 'Create a drawing, short story, small model, or song that is all yours.',
  },
  {
    step: 5,
    title: 'Find Opportunities & Ask Mentors',
    desc: 'Join workshops, exhibitions, or message our 5 Main Admins for help!',
  },
];

export function getInterestPhoto(slug: string): string {
  return (
    INTEREST_PHOTOS[slug] || '/src/assets/images/interest_nature_science_1798134911215.jpg'
  );
}

export function getSimpleDescription(slug: string, fallback: string): string {
  return SIMPLE_KID_DESCRIPTIONS[slug] || fallback;
}
