// Both query interpretation and answer selection share the same per-process quota.
export class ClubModel {
  private calls: number[] = [];
  private cooldown = 0;

  async json(
    instruction: string,
    payload: string,
    schema: object,
    timeout = 5500,
  ): Promise<unknown> {
    const key = process.env.GEMINI_API_KEY?.trim();
    const model =
      process.env.CLUB_SEARCH_AI_MODEL?.trim() || "gemini-3.1-flash-lite";
    const now = Date.now();
    this.calls = this.calls.filter((t) => now - t < 60000);
    if (
      !key ||
      !/^gemini-[a-z0-9.-]+$/.test(model) ||
      this.calls.length >= 14 ||
      now < this.cooldown
    )
      return null;
    this.calls.push(now);
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          signal: AbortSignal.timeout(timeout),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: instruction }] },
            contents: [{ role: "user", parts: [{ text: payload }] }],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 550,
              ...(model === "gemini-3.1-flash-lite"
                ? { thinkingConfig: { thinkingLevel: "MINIMAL" } }
                : {}),
              responseMimeType: "application/json",
              responseSchema: schema,
            },
          }),
        },
      );
      if (response.status === 429) this.cooldown = Date.now() + 60000;
      if (!response.ok) return null;
      const candidate = (await response.json()).candidates?.[0];
      if (candidate?.finishReason && candidate.finishReason !== "STOP")
        return null;
      return JSON.parse(candidate.content.parts[0].text);
    } catch {
      return null;
    }
  }
}
