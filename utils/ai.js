const AI = {
  session: null,
  capabilities: null,

  getModelApi() {
    if (typeof globalThis.LanguageModel !== 'undefined') {
      return { kind: 'global', api: globalThis.LanguageModel };
    }
    if (typeof window !== 'undefined' && window.ai?.languageModel) {
      return { kind: 'legacy', api: window.ai.languageModel };
    }
    return null;
  },

  async init() {
    try {
      const model = this.getModelApi();
      if (!model) {
        console.warn('AI Prompt API not found (LanguageModel / window.ai unavailable).');
        return false;
      }

      if (model.kind === 'global' && typeof model.api.availability === 'function') {
        const langOpts = { expectedOutputs: [{ type: 'text', languages: ['en'] }] };
        let status;
        try {
          status = await model.api.availability(langOpts);
        } catch (_) {
          status = await model.api.availability();
        }
        if (status === 'unavailable' || status === 'no') {
          console.warn('AI Prompt API unavailable:', status);
          return false;
        }
        this.capabilities = { available: status };
        return true;
      }

      if (typeof model.api.capabilities === 'function') {
        const capabilities = await model.api.capabilities();
        if (capabilities.available === 'no') {
          console.warn('AI Prompt API available but model is not ready.');
          return false;
        }
        this.capabilities = capabilities;
        return true;
      }

      return true;
    } catch (e) {
      console.error('Error initializing AI:', e);
      return false;
    }
  },

  async runPrompt(promptText, systemPrompt = '') {
    const model = this.getModelApi();
    if (!model) return null;

    try {
      const langOpts = model.kind === 'global'
        ? { expectedOutputs: [{ type: 'text', languages: ['en'] }] }
        : {};
      const createOpts = systemPrompt
        ? (model.kind === 'global'
            ? { ...langOpts, initialPrompts: [{ role: 'system', content: systemPrompt }] }
            : { systemPrompt })
        : langOpts;
      const session = await model.api.create(createOpts);
      const result = await session.prompt(promptText);
      session.destroy?.();
      return result;
    } catch (e) {
      console.error('AI Prompt failed:', e);
      return null;
    }
  },

  // --- Specific Features ---

  async enhanceText(text, mode) {
    let systemPrompt = "You are a helpful writing assistant.";
    let prompt = "";

    switch (mode) {
      case 'clear':
        prompt = `Rewrite the following text to be clearer and easier to understand:\n\n${text}`;
        break;
      case 'concise':
        prompt = `Rewrite the following text to be concise and to the point:\n\n${text}`;
        break;
      case 'simple':
        prompt = `Rewrite the following text using simple language suitable for a general audience:\n\n${text}`;
        break;
      case 'verbose':
        prompt = `Expand on the following text, adding more detail and explanation:\n\n${text}`;
        break;
      default:
        return text;
    }

    return await this.runPrompt(prompt, systemPrompt);
  },

  async generateReview(text) {
    const systemPrompt = "You are a study assistant creating flashcards.";
    const prompt = `Based on the following notes, generate a set of flashcards (Question and Answer) to help review the material. 
    Ensure every key point is covered. Format as "Q: [Question] \nA: [Answer]".
    
    Notes:
    ${text}`;

    return await this.runPrompt(prompt, systemPrompt);
  },

  async generateQuiz(text) {
    const systemPrompt = "You are a teacher creating a quiz.";
    const prompt = `Create a multiple-choice quiz based on the following notes. 
    Provide 3-5 questions. For each question, list 4 options (A, B, C, D) and indicate the correct answer at the end.
    
    Notes:
    ${text}`;

    return await this.runPrompt(prompt, systemPrompt);
  },

  async suggestImprovement(text) {
    // "Suggest as I type" logic
    // We want quick, non-intrusive grammar/clarity checks.
    const systemPrompt = "You are an editor. Check for grammar mistakes or suggest a better phrasing. If the text is fine, reply with 'OK'.";
    const prompt = `Check this text: "${text}". 
    If there are errors or it's awkward, provide a short, single-sentence suggestion. 
    If it is good, just say "OK".`;

    const result = await this.runPrompt(prompt, systemPrompt);
    if (result && (result.trim() === 'OK' || result.trim() === 'Ok')) {
      return null;
    }
    return result;
  }
};
