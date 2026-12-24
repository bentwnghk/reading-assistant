import type { PrewritingSettings, PrewritingTask } from "@/utils/prewriting";

/** Realistic AI replies for the pre-writing worksheet tests (restaurant review task, extra support). */

export const TASK: PrewritingTask = {
  title: "Restaurant review for the school magazine",
  topic:
    "You recently visited a restaurant with your family or friends.\nWrite a review for your school magazine. Describe the food and the service, and say whether you would recommend the restaurant.",
  essayType: "js-writing",
  suggestedWords: 150,
  imageSize: 0,
};

export const SETTINGS: PrewritingSettings = {
  age: 13,
  support: { language: "extra", ideas: "extra", plan: "extra" },
  modelTopic: "parallel",
  organizer: "auto",
  chinese: true,
};

export const RAW_BRIEF = {
  textType: "restaurant review",
  textTypeZh: "餐廳評論",
  contentPoints: ["describe the food", "describe the service", "give a recommendation"],
  stages: [
    { name: "Restaurant details", nameZh: "餐廳資料", purpose: "Give the key facts." },
    { name: "Introduction", nameZh: "引言", purpose: "Say when, why and with whom you went." },
    { name: "Food and service", nameZh: "食物及服務", purpose: "Describe the experience." },
    { name: "Recommendation", nameZh: "推薦", purpose: "Give your final opinion." },
  ],
};

export const RAW = {
  pat: {
    purpose: {
      question: "What is the purpose of your review?",
      questionZh: "你的評論有甚麼目的？",
      options: [
        { text: "to help students decide if they should visit the restaurant", correct: true },
        { text: "to teach students how to cook the dishes at home", correct: false },
        { text: "to complain to the manager about the restaurant", correct: false },
      ],
      explanation: "A review gives information and an opinion so that readers can decide.",
    },
    audience: {
      question: "Who will read your review?",
      questionZh: "誰會閱讀你的評論？",
      options: [
        { text: "the people who work at the restaurant", correct: false },
        { text: "students at your school", correct: true },
        { text: "tourists who are visiting Hong Kong", correct: false },
      ],
      explanation: "The review is for the school magazine.",
    },
    tone: {
      question: "What tone should you use?",
      questionZh: "你應該用甚麼語氣？",
      options: [
        { text: "friendly", correct: true },
        { text: "informative", correct: true },
        { text: "angry", correct: false },
        { text: "very formal", correct: false },
        { text: "secretive", correct: false },
      ],
      explanation: "Friendly for schoolmates, informative because they need facts.",
    },
    reminders: [
      { text: "Use 'I' and 'we' to share your own experience.", textZh: "用「I」和「we」分享個人經驗。" },
      { text: "Give facts, such as the price and the location.", textZh: "提供價錢和地點等資料。" },
    ],
  },
  structure: {
    intro: "A review describes an experience and gives an opinion. A good review has clear details and honest reasons.",
    introZh: "評論描述一次經歷並提出意見。",
    blocks: [
      { label: "Title", labelZh: "標題", note: "Tell readers what the text is about.", text: "A Night at Starlight Cinema" },
      {
        label: "General information",
        labelZh: "基本資料",
        note: "List the key facts.",
        text: "Location: Sha Tin\nPrice: $60-$90\nDate of visit: 3 May",
      },
      {
        label: "Reason for visiting",
        labelZh: "到訪原因",
        note: "Say when, why and with whom you went.",
        text: "I love films, so I really wanted to try the new cinema in Sha Tin. Last Friday, I finally went there with my cousin.",
      },
      {
        label: "Description of the place",
        labelZh: "環境描述",
        note: "Say what you saw, heard and felt.",
        text: "The hall was small but cosy, and the soft seats felt like clouds. The sound was so clear that we could hear every whisper.",
      },
      {
        label: "Comment on the staff",
        labelZh: "對職員的評價",
        note: "Say how people treated you.",
        text: "Luckily, the staff were patient and helpful. They showed us to our seats and gave us a free poster.",
      },
      {
        label: "Final recommendation",
        labelZh: "總結推薦",
        note: "Tell readers what they should do.",
        text: "Starlight Cinema is a must-visit for film lovers. Book early because the tickets sell out quickly!",
      },
    ],
    features: [
      { name: "simple past tense", nameZh: "過去式", use: "to talk about what happened during the visit", examples: ["wanted", "went", "felt"] },
      { name: "adjectives", nameZh: "形容詞", use: "to describe what you see, hear and feel", examples: ["cosy", "soft", "patient and helpful"] },
      { name: "first person pronouns", nameZh: "第一人稱代詞", use: "to share your own experience", examples: ["I", "we", "us"] },
      { name: "expressions of time", nameZh: "時間用語", use: "to say when you went", examples: ["Last Friday"] },
    ],
  },
  language: {
    groups: [
      {
        heading: "Words to describe food",
        headingZh: "形容食物",
        sets: [
          {
            label: "Positive",
            items: [
              { term: "tasty", meaning: "nice to eat", zh: "美味的" },
              { term: "crispy", meaning: "dry and nice to bite", zh: "香脆的" },
              { term: "freshly made", meaning: "made just now", zh: "新鮮製作的" },
            ],
          },
          {
            label: "Negative",
            items: [
              { term: "greasy", meaning: "with too much oil", zh: "油膩的" },
              { term: "overcooked", meaning: "cooked for too long", zh: "煮得過熟的" },
            ],
          },
        ],
      },
      {
        heading: "Words to talk about service",
        headingZh: "談論服務",
        sets: [
          {
            label: "Positive",
            items: [
              { term: "helpful", meaning: "happy to help", zh: "樂於助人的" },
              { term: "attentive", meaning: "noticing what you need", zh: "周到的" },
            ],
          },
          { label: "Negative", items: [{ term: "rude", meaning: "not polite", zh: "無禮的" }, { term: "slow", meaning: "", zh: "慢的" }] },
        ],
      },
      {
        heading: "Words to talk about the place",
        headingZh: "談論環境",
        sets: [{ label: "", items: [{ term: "cosy", meaning: "small and comfortable", zh: "舒適的" }, { term: "noisy", meaning: "with too much sound", zh: "嘈吵的" }] }],
      },
    ],
    patterns: [
      { use: "Talking about what you ordered", useZh: "談論點了的菜", pattern: "Subject + ordered + food", example: "My brother and I ordered a large pizza.", exampleZh: "我和哥哥點了一個大薄餅。", frame: "I ordered ___ and my friend ordered ___.", frameAnswer: "I ordered the baked salmon and my friend ordered a bowl of noodles." },
      { use: "Describing the food", useZh: "形容食物", pattern: "Subject + tasted / looked + adjective", example: "The soup tasted spicy.", exampleZh: "那碗湯嚐起來很辣。", frame: "The ___ tasted ___.", frameAnswer: "The salmon tasted fresh and crispy." },
    ],
    phrases: [
      { heading: "Introducing the restaurant", headingZh: "介紹餐廳", items: ["I have always wanted to try ...", "Last weekend, I went to ...", "It is located in ..."], itemsZh: ["我一直很想試試……", "上個週末，我去了……", "它位於……"] },
      { heading: "Giving a recommendation", headingZh: "作出推薦", items: ["I would definitely go back because ...", "It is a must-try for ..."], itemsZh: ["我一定會再去，因為……", "這是……必試的。"] },
    ],
    practice: [
      { sentence: "The waiter was very ___ and answered all our questions.", answer: "helpful" },
      { sentence: "The chips were hot and ___, so I ate them all.", answer: "crispy" },
      { sentence: "The meat was hard because it was ___.", answer: "overcooked" },
    ],
  },
  ideas: {
    organizer: "mindmap",
    centre: "My visit to the restaurant",
    nodes: [
      { title: "The restaurant", titleZh: "餐廳", questions: ["What is it called?", "Where is it?"], examples: ["Tai Po", "in a mall", "near school"], starter: "The restaurant is in ...", sampleNotes: ["The Blue Kitchen", "in Tai Po, near the station", "about $80 each"] },
      { title: "The visit", titleZh: "到訪", questions: ["Who did you go with?", "Why did you go?"], examples: ["a birthday", "a friend's advice"], starter: "I went there because ...", sampleNotes: ["last Saturday evening", "with my family", "to celebrate my mum's birthday"] },
      { title: "The food", titleZh: "食物", questions: ["What did you order?", "How did it taste?"], examples: ["noodles", "too salty", "crispy"], starter: "The best dish was ...", sampleNotes: ["baked salmon with rice", "fresh and crispy", "a little too salty"] },
      { title: "The service", titleZh: "服務", questions: ["Were the staff friendly?"], examples: ["quick", "polite", "forgot our order"], starter: "The staff were ...", sampleNotes: ["very polite", "the food came quickly"] },
      { title: "My opinion", titleZh: "我的意見", questions: ["Would you go again?"], examples: ["good value", "too expensive"], starter: "I would ...", sampleNotes: ["go back with friends", "good value for money"] },
    ],
  },
  plan: {
    stages: [
      {
        heading: "Restaurant details",
        headingZh: "餐廳資料",
        words: 20,
        questions: [{ question: "What is the restaurant called?", hint: "" }, { question: "Where is it?", hint: "Kowloon? In a mall?" }, { question: "How much did you pay?", hint: "$50-$100 each?" }],
        prompts: ["Name:", "Location:"],
        frames: ["Name: ___", "Location: ___"],
        sampleNotes: ["The Blue Kitchen", "in Tai Po, near the station", "about $80 each"],
        sampleDraft: "The Blue Kitchen is a small restaurant in Tai Po, near the station. A meal costs about $80 each.",
      },
      {
        heading: "Introduction",
        headingZh: "引言",
        words: 35,
        questions: [{ question: "When did you go?", hint: "Yesterday? On Friday evening?" }, { question: "Who did you go with?", hint: "Family? Friends?" }, { question: "Why did you go?", hint: "" }],
        prompts: ["I went with", "I went there because"],
        frames: ["I went to this restaurant ___ with ___.", "We chose it because ___."],
        sampleNotes: ["last Saturday evening", "with my family", "to celebrate my mum's birthday"],
        sampleDraft: "I went to this restaurant last Saturday evening with my family. We chose it because my mum wanted to celebrate her birthday there.",
      },
      {
        heading: "Food and service",
        headingZh: "食物及服務",
        words: 65,
        questions: [{ question: "What did you order?", hint: "A noodle dish? A dessert?" }, { question: "How was the food?", hint: "Delicious? Bland?" }, { question: "How was the service?", hint: "Quick? Polite?" }],
        prompts: ["I ordered", "The food was", "The staff were"],
        frames: ["We ordered ___.", "The ___ tasted ___ because ___.", "The staff were ___."],
        sampleNotes: ["baked salmon with rice", "fresh and crispy, a little too salty", "very polite and quick"],
        sampleDraft: "We ordered baked salmon with rice and a bowl of noodles. The salmon tasted fresh and crispy, but the noodles were a little too salty. The staff were very polite and the food came quickly.",
      },
      {
        heading: "Recommendation",
        headingZh: "推薦",
        words: 30,
        questions: [{ question: "Would you go there again?", hint: "Why? Why not?" }],
        prompts: ["Yes / No, because"],
        frames: ["I would recommend this restaurant to ___ because ___."],
        sampleNotes: ["would go back with friends", "good value for money"],
        sampleDraft: "I would recommend this restaurant to my friends because the food is good value for money. I will definitely go back again.",
      },
    ],
    tips: [
      { text: "Include exact details to help your readers.", textZh: "加入具體細節以幫助讀者。" },
      { text: "Use adjectives to describe the taste of the food.", textZh: "用形容詞描述食物味道。" },
    ],
    checklist: [
      { text: "I have described the food and the service.", textZh: "我已描述食物和服務。" },
      { text: "I have given a clear recommendation.", textZh: "我已清楚作出推薦。" },
      { text: "I have used the simple past tense.", textZh: "我已使用過去式。" },
    ],
  },
};
