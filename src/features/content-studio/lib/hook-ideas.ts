import type { CaptionVoice } from "@/features/content-studio/lib/studio-caption";

/** Non-promotional editorial questions. The merchant chooses one, then can edit it freely. */
export function editorialHookIdeas(lang: "ar" | "en", voice: CaptionVoice): readonly string[] {
  if (lang === "en") {
    return [
      "What catches your eye first?",
      "Little details or a big first impression?",
      "What makes something worth keeping?",
      "What makes a choice feel like you?",
    ];
  }
  const suffix = voice === "sh" ? "ش" : voice === "j" ? "ج" : "كم";
  return [
    `شنو أول شي يلفت انتباه${suffix}؟`,
    "التفاصيل الصغيرة أو الانطباع الأول؟",
    `شنو يخلي الشي يستاهل مكانه عند${suffix}؟`,
    `شنو يخلي الاختيار يشبه${suffix}؟`,
  ];
}
