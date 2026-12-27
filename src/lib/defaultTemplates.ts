import type { PlanTemplate } from '../types';

export const DEFAULT_TEMPLATES: Omit<PlanTemplate, 'ownerId'>[] = [
  {
    id: 'tpl-workout-beginner-4day',
    title: 'Beginner Full Body (4-Day)',
    category: 'Workout',
    goal: 'General Fitness',
    isCustom: false,
    content: `DAY 1 — Full Body A
• Goblet Squat: 3 x 12
• Push-ups (or Incline Push-ups): 3 x 10-12
• Seated Cable Row: 3 x 12
• Dumbbell Shoulder Press: 3 x 10
• Plank: 3 x 30-45 sec

DAY 2 — Full Body B
• Dumbbell Romanian Deadlift: 3 x 12
• Dumbbell Bench Press: 3 x 10
• Lat Pulldown: 3 x 12
• Walking Lunges: 2 x 10 each leg
• Dead Bug / Crunches: 3 x 15

DAY 3 — Rest / Light Walk (30 min)

DAY 4 — Full Body C
• Leg Press: 3 x 12
• Incline Dumbbell Press: 3 x 10
• Single-Arm Dumbbell Row: 3 x 10 each
• Lateral Raises: 3 x 15
• Hammer Curls: 2 x 12

DAY 5 — Full Body D (Core & Conditioning)
• Kettlebell Swings / Step-Ups: 3 x 12
• Machine Chest Press: 3 x 12
• Face Pulls: 3 x 15
• Tricep Rope Pushdown: 3 x 12
• Hanging Knee Raises: 3 x 12
• 10 min incline treadmill walk

Note: Rest 60-90 sec between sets. Warm up for 5-7 min before starting.`,
  },
  {
    id: 'tpl-workout-fat-loss',
    title: 'Fat Loss Circuit',
    category: 'Workout',
    goal: 'Weight Loss',
    isCustom: false,
    content: `Perform each circuit for 4 rounds. Rest 30 sec between exercises, 90 sec between rounds.

CIRCUIT A (Lower + Heart Rate)
• Bodyweight / Goblet Squats: 15 reps
• Mountain Climbers: 40 sec
• Kettlebell Deadlift: 15 reps
• High Knees / Jumping Jacks: 40 sec

CIRCUIT B (Upper + Core)
• Push-ups: 12-15 reps
• Bent-Over Dumbbell Row: 12 reps
• Dumbbell Thrusters: 10 reps
• Plank Shoulder Taps: 40 sec

FINISHER (12 min)
• Treadmill Incline Walk (Speed 5, Incline 10): 6 min
• Rowing / Cycling Intervals (30s fast / 30s slow): 6 min

Target: 8,000–10,000 daily steps + hydration 3.5L/day.`,
  },
  {
    id: 'tpl-workout-ppl',
    title: 'Push-Pull-Legs (Muscle Gain)',
    category: 'Workout',
    goal: 'Muscle Gain',
    isCustom: false,
    content: `6-Day Split (Progressive Overload Focus)

PUSH (Chest, Shoulders, Triceps)
• Barbell Bench Press: 4 x 6-8
• Incline Dumbbell Press: 3 x 8-10
• Seated Overhead Press: 3 x 8-10
• Cable Lateral Raises: 4 x 12-15
• Tricep Rope Pushdown: 3 x 12
• Overhead Tricep Extension: 3 x 12

PULL (Back, Rear Delts, Biceps)
• Weighted Pull-Ups / Lat Pulldown: 4 x 8-10
• Barbell / T-Bar Row: 4 x 8-10
• Seated Cable Row: 3 x 10-12
• Face Pulls: 3 x 15
• Barbell Bicep Curl: 3 x 10
• Hammer Curls: 3 x 12

LEGS (Quads, Hamstrings, Calves)
• Barbell Squat: 4 x 6-8
• Romanian Deadlift: 3 x 8-10
• Leg Press: 3 x 10-12
• Seated Leg Curl: 3 x 12
• Standing Calf Raises: 4 x 15
• Hanging Leg Raises: 3 x 12-15`,
  },
  {
    id: 'tpl-workout-home-travel',
    title: 'Home / Travel Workout',
    category: 'Workout',
    goal: 'General Fitness',
    isCustom: false,
    content: `Zero-Equipment 30-Minute Session (4 Rounds)

• Air Squats: 20 reps
• Push-ups (regular or knee): 12-15 reps
• Reverse Lunges: 10 each leg
• Pike Push-ups: 8-10 reps
• Glute Bridges: 15 reps
• Superman Holds: 12 reps (2 sec squeeze)
• Forearm Plank: 45 sec

Optional Cardio Finisher:
• Burpees: 10 reps x 3 sets (60 sec rest)

Tip: Focus on slow, controlled reps (2 sec down, 1 sec pause).`,
  },
  {
    id: 'tpl-diet-veg-fatloss',
    title: 'Veg Weight Loss Plan',
    category: 'Diet',
    goal: 'Weight Loss',
    isCustom: false,
    content: `Daily Target: ~1,550–1,700 kcal | ~85-95g Protein

EARLY MORNING (6:30 AM)
• Warm water + lemon + 5 soaked almonds

BREAKFAST (8:30 AM)
• 2 Moong Dal Chillas (or Besan Chilla) with 50g low-fat paneer filling
• Green mint chutney

MID-MORNING (11:30 AM)
• 1 seasonal fruit (apple / papaya / guava) + black coffee or green tea

LUNCH (1:30 PM)
• 1-2 multigrain rotis (or 1 cup brown rice)
• 1 bowl thick dal / rajma / chana
• 100g sautéed tofu or paneer bhurji
• Big bowl cucumber, tomato & carrot salad

EVENING SNACK (5:00 PM)
• 1 cup roasted makhana or chana + unsweetened tea

DINNER (8:00 PM)
• 100g grilled paneer tikka OR soya chunk stir-fry (50g dry)
• Sautéed seasonal vegetables / clear veg soup
• Note: Avoid fried snacks & sugary chai.`,
  },
  {
    id: 'tpl-diet-nonveg-gain',
    title: 'Non-Veg Muscle Gain Plan',
    category: 'Diet',
    goal: 'Muscle Gain',
    isCustom: false,
    content: `Daily Target: ~2,600–2,800 kcal | ~145-160g Protein

BREAKFAST (8:00 AM)
• 4 whole eggs + 2 egg whites omelette
• 2 whole wheat toast slices
• 1 banana

MID-MORNING (11:00 AM)
• 1 scoop Whey Protein in milk/water
• 1 handful roasted peanuts or almonds (30g)

LUNCH (1:30 PM)
• 150g grilled chicken breast (or fish curry, less oil)
• 1.5 cups cooked rice + 1 bowl dal
• Green salad + 1 bowl curd

PRE-WORKOUT (5:00 PM)
• 2 boiled potatoes or 2 bananas + black coffee (30 min prior)

POST-WORKOUT (7:30 PM)
• 1 scoop Whey Protein + creatine (optional)

DINNER (9:00 PM)
• 150g chicken / 4 egg whites + 2 rotis
• Stir-fried broccoli/beans/spinach

Hydration: 4L water/day | Sleep: 7-8 hrs.`,
  },
  {
    id: 'tpl-diet-student-hostel',
    title: 'Budget Student / Hostel High-Protein',
    category: 'Diet',
    goal: 'Muscle Gain',
    isCustom: false,
    content: `High-Protein Indian Mess & Hostel Friendly Plan (~110g Protein)

BREAKFAST
• 50g oats with milk + 1 tbsp peanut butter + 1 banana
  (Or 3-4 boiled eggs if hostel provides/allows kettle)

MID-DAY
• 50g roasted chana (sattu shake with cold water, lemon, jeera & black salt — super budget protein!)

LUNCH (Mess Friendly)
• 3 rotis / rice + 2 bowls thick dal / rajma / chole
• Add 1 packet curd (dahi) for gut health & extra protein

EVENING PRE-WORKOUT
• 2 bananas + ₹10 black coffee sachet

POST-WORKOUT / DINNER
• 50g soya chunks (boiled & tossed with chaat masala/onion) = ~26g protein
• Mess roti & sabzi (pick paneer/egg days whenever served)

Weekly Budget Essentials:
• Soya chunks (500g), Roasted Chana (1kg), Oats (1kg), Peanut Butter (1kg), Egg tray.`,
  },
];
