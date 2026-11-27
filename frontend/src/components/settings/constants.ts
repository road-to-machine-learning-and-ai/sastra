export const PRESET_AVATARS = [
  { id: "apsara", name: "Apsara Celestial", url: "https://api.dicebear.com/7.x/bottts/svg?seed=Apsara" },
  { id: "bayon", name: "Bayon Sage", url: "https://api.dicebear.com/7.x/bottts/svg?seed=Bayon" },
  { id: "angkor", name: "Angkor Guardian", url: "https://api.dicebear.com/7.x/bottts/svg?seed=Angkor" },
  { id: "lotus", name: "Lotus Blossom", url: "https://api.dicebear.com/7.x/bottts/svg?seed=Lotus" },
  { id: "cybermonk", name: "Cyber Monk", url: "https://api.dicebear.com/7.x/bottts/svg?seed=CyberMonk" },
  { id: "pioneer", name: "Tech Pioneer", url: "https://api.dicebear.com/7.x/bottts/svg?seed=Sokha" },
];

export interface VoicePersona {
  id: string;
  name: string;
  role: string;
  category: "educator" | "elder" | "professional" | "youth" | "monastic" | "english";
  desc: string;
  sampleText: string;
}

export const KHMER_VOICE_PERSONAS: VoicePersona[] = [
  // 1. Professors & Teachers
  { id: "prof-chan", name: "សាស្ត្រាចារ្យ ច័ន្ទ (Prof. Chan)", role: "Senior Professor", category: "educator", desc: "សំឡេងសាស្ត្រាចារ្យជាន់ខ្ពស់ ធ្ងន់ និងប្រកបដោយគតិបណ្ឌិត", sampleText: "សួស្តីប្អូនៗនិស្សិត ខ្ញុំបាទសាស្ត្រាចារ្យ ច័ន្ទ។" },
  { id: "teacher-sokha", name: "លោកគ្រូ សុខា (Teacher Sokha)", role: "Tech & STEM Educator", category: "educator", desc: "សំឡេងគ្រូបង្រៀនបច្ចេកវិទ្យា ស្វាហាប់ ច្បាស់ និងរស់រវើក", sampleText: "សួស្តីទាំងអស់គ្នា! ខ្ញុំបាទលោកគ្រូ សុខា ផ្នែកបច្ចេកវិទ្យា។" },
  { id: "teacher-bopha", name: "អ្នកគ្រូ បុប្ផា (Teacher Bopha)", role: "Literature Educator", category: "educator", desc: "សំឡេងអ្នកគ្រូអក្សរសាស្ត្រខ្មែរ ស្រទន់ ច្បាស់ និងកក់ក្តៅ", sampleText: "សួស្តីកូនៗសិស្សានុសិស្ស អ្នកគ្រូឈ្មោះ បុប្ផា។" },
  { id: "km-KH-PisethNeural", name: "លោកគ្រូ ពិសិដ្ឋ (Piseth)", role: "Standard Male Voice", category: "educator", desc: "សំឡេងគ្រូបង្រៀនបុរសធម្មជាតិ ស្តង់ដារទូទៅ", sampleText: "ជម្រាបសួរ! ខ្ញុំបាទឈ្មោះ ពិសិដ្ឋ សូមស្វាគមន៍មកកាន់ សាស្ត្រា AI។" },
  { id: "km-KH-SreymomNeural", name: "អ្នកគ្រូ ស្រីមុំ (Sreymom)", role: "Standard Female Voice", category: "educator", desc: "សំឡេងគ្រូបង្រៀននារីធម្មជាតិ ស្តង់ដារទូទៅ", sampleText: "ជម្រាបសួរ! នាងខ្ញុំឈ្មោះ ស្រីមុំ រីករាយណាស់ដែលបានជួយលោកអ្នក។" },

  // 2. Elders & Traditional Storytellers
  { id: "grandpa-kong", name: "លោកតា គង់ (Grandpa Kong)", role: "Elder Historian", category: "elder", desc: "សំឡេងព្រឹទ្ធាចារ្យនិទានរឿងប្រវត្តិសាស្ត្រ និងសាស្ត្រាស្លឹករឹត", sampleText: "ឱចៅៗអើយ! ថ្ងៃនេះតាមានរឿងប្រវត្តិសាស្ត្រនិទានឱ្យស្តាប់។" },
  { id: "grandma-mao", name: "លោកយាយ ម៉ៅ (Grandma Mao)", role: "Folk Storyteller", category: "elder", desc: "សំឡេងលោកយាយចាស់ទុំនិទានរឿងព្រេង និងដំបូន្មានជីវិត", sampleText: "ស្តាប់ដំបូន្មានយាយណា៎ចៅ ធ្វើការអ្វីត្រូវមានចិត្តអំណត់។" },

  // 3. Monastic & Serenity
  { id: "monk-dhammo", name: "ព្រះតេជគុណ ធម្មរង្សី (Ven. Dhammo)", role: "Dhamma & Serenity", category: "monastic", desc: "សំឡេងធម្មទេសនា ស្ងប់ស្ងាត់ សន្តិភាព និងតម្រង់ផ្លូវចិត្ត", sampleText: "ចម្រើនពរញាតិញោមពុទ្ធបរិស័ទ សូមឱ្យមានសេចក្តីស្ងប់ក្នុងចិត្ត។" },

  // 4. Broadcasters & Executives
  { id: "news-sopheap", name: "កញ្ញា សុភាព (Presenter Sopheap)", role: "News Broadcaster", category: "professional", desc: "សំឡេងពិធីការិនី និងអ្នកអានព័ត៌មានផ្លូវការច្បាស់ៗ", sampleText: "ជម្រាបសួរលោកអ្នកនាងកញ្ញា នាងខ្ញុំ សុភាព ពីកម្មវិធីផ្សាយព័ត៌មាន។" },
  { id: "biz-vaddhana", name: "លោក វឌ្ឍនា (Entrepreneur Vaddhana)", role: "Executive & Tech", category: "professional", desc: "សំឡេងសហគ្រិន និងអ្នកជំនួញស្វាហាប់ មានទំនុកចិត្តខ្ពស់", sampleText: "សួស្តីដៃគូអាជីវកម្ម! ខ្ញុំបាទ វឌ្ឍនា ស្វាគមន៍មកកាន់យុទ្ធសាស្ត្រថ្មី។" },

  // 5. Youth & Learners
  { id: "youth-dara", name: "យុវជន តារា (Youth Dara)", role: "Modern Youth", category: "youth", desc: "សំឡេងយុវជនជំនាន់ថ្មី ស្រស់ស្រាយ រហ័ស និងទាន់សម័យ", sampleText: "សួស្តីបងប្អូន! ខ្ញុំ តារា មកពីសហគមន៍យុវជនឌីជីថល។" },
  { id: "young-devi", name: "កុមារី ទេវី (Young Devi)", role: "Young Learner", category: "youth", desc: "សំឡេងកុមារីរៀនសូត្រ ស្រស់ថ្លា គួរឱ្យស្រឡាញ់", sampleText: "ចាសជម្រាបសួរ! អូនឈ្មោះ ទេវី អូនចូលចិត្តរៀនភាសាខ្មែរណាស់។" },

  // 6. English Narrator
  { id: "en-US-AvaNeural", name: "Ava Neural HD", role: "English Narrator", category: "english", desc: "Expressive English narrator & multilingual voice", sampleText: "Hello, I am Ava, your English narrator for Sastra AI." },
];
