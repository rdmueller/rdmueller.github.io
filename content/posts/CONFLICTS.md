# Post metadata: where the sources disagree

Written by `scripts/extract-post-metadata.mjs`. Do not edit: decide, change the rules in the script, run it again.

101 posts. 0 have a conflict no rule decides, 0 lack a required field, in 69 a rule decided between sources.

## Open conflicts

None.

## To check: English post, German description

The page says the same today, so no rule is broken. The description goes into search results and link previews.

| Post | Description |
|---|---|
| 200-line-prompt | Ein 200-Zeilen System-Prompt vs. fünf Wörter mit Semantic Anchors. Weniger ist mehr, wenn die Anker stimmen. |
| 200-stars | Semantic Anchors erreicht 200 GitHub-Stars in 10 Tagen. Was funktioniert hat und warum. |
| ai-image-generation | Ein Abend mit der OpenAI API: 65 Bilder generiert, Stile verglichen, Charakter-Konsistenz getestet. Was funktioniert, was nicht. |
| ai-license-paradox | KI kann rechtlich nichts besitzen. Copyright erfordert menschliche Urheberschaft. Wenn niemand den Code besitzt, bricht das gesamte Lizenz-Framework zusammen. |
| closed-loop-coding | Prompting ist offener Regelkreis. Agentic Coding ist geschlossener Regelkreis. Bessere Tests schlagen bessere Prompts. |
| dacli-llm-tool | dacli: Ein CLI-Tool das LLMs strukturierten Zugang zu Dokumentation gibt - wie LSP für Code. Hierarchische Navigation, Relevanz-Suche, programmatische Bearbeitung. |
| devcontainer-claude | Claude Code in einem DevContainer ausführen: Reproduzierbare, isolierte Entwicklungsumgebung für AI-Coding. |
| docs-as-code-training | Neues Docs-as-Code Training bei Socreatory: arc42, AsciiDoc, docToolchain, CI/CD-Pipelines für Dokumentation. |
| doctoolchain-rb | Nach 8 Jahren Docs-as-Code: Dokumentation muss jetzt zwei Zielgruppen bedienen - Menschen UND KI-Systeme. Die Frage ist nicht mehr 'Wie schreiben wir Docs?' sondern 'Wie wird KI unsere Docs lesen?' |
| eichhorsts-principle | Ein LLM ist ein verrauschter Kanal. Compiler, Tests und Code Review sind die Fehlerkorrektur. Shannon erklärt, warum Agentic Coding funktioniert. |
| ide-is-dead | Die klassische IDE verliert ihre Relevanz. AI-Agenten brauchen keine GUI, sie brauchen CLI-Tools und Feedback-Loops. |
| pyramid-principle | Semantic Anchors für effiziente LLM-Kommunikation: Statt langer Erklärungen einfach 'Pyramid Principle' sagen - aktiviert sofort BLUF, SCQ, MECE und mehr. |
| raspberry-pi-llm | Experiment: Kann ein Raspberry Pi 5 lokale LLMs für Coding-Assistenz ausführen? Der Showstopper: 11.000 Token System-Prompt bei 5 tok/s = mehrere Minuten nur für den Input. |
| semantic-anchors-catalog | Katalog mit 21+ Semantic Anchors für Software-Architektur, Testing, Requirements, Entscheidungsfindung und Dokumentation. Open Source auf GitHub. |
| semantic-anchors-video | Neue Video-Serie zu Semantic Anchors: Konzept, Anwendung, Katalog. Auf YouTube und der Semantic Anchors Website. |
| semantic-anchors-webapp | Die Semantic Anchors Website ist jetzt eine interaktive Web-App mit Suche, Filtern und Qualitätsbewertung. |
| show-me-the-code | Spec-Driven Development: PRD, Architektur, Tests, dann Code. Der Workflow für produktionsreife AI-generierte Software. |
| socratic-method-anchor | Die Sokratische Methode als Semantic Anchor: LLMs stellen bessere Fragen statt vorschnelle Antworten zu geben. |
| solid-semantic-anchor | SOLID als Semantic Anchor: Wie fünf Buchstaben ein ganzes Architekturparadigma in LLMs aktivieren. |
| vacuum-cleaner-duck-typing | Was Staubsauger-Philosophie mit Duck Typing zu tun hat: Wenn es funktioniert, ist es richtig. |
| vibe-coding-risk-radar | 5 Dimensionen, 4 Tiers, konkrete Mitigationsmaßnahmen. Ein Framework zur Risikobewertung von KI-generiertem Code. |

## Decided by rule

The record holds the value of the winning source. The other sources still say something else on the page:
that is what the pipeline repairs when it writes the pages from the records.

| Field | Posts |
|---|---|
| tags | 54 |
| description | 40 |
| image | 35 |
| title | 12 |
| imageAlt | 2 |
| date | 1 |

### 200-line-prompt

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Semantic Anchors |
| tags | article | AI, Semantic Anchors, Prompting |
| image | **hero** (record) | images/blog/linkedin/200-line-prompt.png |
| image | og:image | images/ralf-mueller.jpg |

### 200-stars

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Semantic Anchors |
| tags | article | AI, Semantic Anchors, Open Source |
| image | **hero** (record) | images/blog/linkedin/200-stars.png |
| image | og:image | images/ralf-mueller.jpg |

### agentic-coding-weekend

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Three days. 158 commits. 44 pull requests merged. I did not type a single line of code. What a weekend on docToolchain main-4.x looked like when the bottleneck stopped being typing — and what it means for unpaid, single-maintainer open source. |
| description | meta description, og:description, JSON-LD | Three days. 158 commits. 44 PRs. I did not type a single line of code. What a weekend on docToolchain main-4.x looked like when the bottleneck stopped being typing. |

### agents-vs-workflows

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Agentic Coding |
| tags | article | AI Coding, Agentic Coding |

### ai-image-generation

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Agentic Coding |
| tags | article | AI, Image Generation, OpenAI |
| image | **hero** (record) | images/blog/linkedin/ai-image-generation.jpg |
| image | og:image | images/ralf-mueller.jpg |

### ai-inventory

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Photo-based inventory with Claude Code: AI recognizes books, games and objects from shelf photos, including vertical spine text. |
| description | meta description | I used Claude Code to build a photo-based inventory system for my apartment. AI recognizes books, games and objects from shelf photos, including vertical spine text. |
| tags | **blog.json** (record) | Agentic Coding |
| tags | article | AI Coding, Agentic Coding |

### ai-license-paradox

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | No Person, No Rights, No Responsibility: Why AI Contributors Break Our License System |
| title | <title>, og:title, twitter:title | No Person, No Rights, No Responsibility |
| description | **blog.json** (record) | KI kann rechtlich nichts besitzen. Copyright erfordert menschliche Urheberschaft. Wenn niemand den Code besitzt, bricht das gesamte Lizenz-Framework zusammen. |
| description | meta description, og:description, twitter:description | Why AI Contributors Break Our License System - exploring the legal paradox of AI-generated code |
| tags | **blog.json** (record) | Opinion |
| tags | article | AI, Open Source, Legal |
| image | **hero** (record) | images/blog/linkedin/ai-license-paradox.jpg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### alternative-sicht-ki

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | Meine alternative Sicht auf KI Modelle |
| title | <title>, og:title, twitter:title | Alternative Sicht auf KI Modelle |
| description | **blog.json** (record) | Die Medien haben eine verschobene Sicht: Claude Sonnet übertrifft OpenAI für Software-Entwicklung. Mistral und Black Forest Labs führen Leaderboards an. Europa hat kompetitive KI-Fähigkeiten. |
| description | meta description, og:description, twitter:description | Meine alternative Sicht auf KI Modelle - Europa ist stärker als gedacht |
| tags | **blog.json** (record) | Opinion |
| tags | article | AI, Europe, Opinion |
| image | **hero** (record) | images/blog/linkedin/alternative-sicht-ki.jpg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### arc42-ai-cockpit

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Software Architecture, Documentation |
| tags | article | Software Architecture, arc42, GenAI, Agentic Coding |

### bausteinsicht-drawio

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Software Architecture, Documentation |
| tags | article | Software Architecture, draw.io, Docs-as-Code |
| image | **hero** (record) | images/blog/linkedin/bausteinsicht-drawio.jpg |
| image | og:image | images/ralf-mueller.jpg |

### bausteinsicht-launch

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Your LLM assistant starts every session like a new colleague on their first day. Docs-as-Code is no longer a convenience. It is infrastructure. Bausteinsicht is now open source. |
| description | meta description, og:description, JSON-LD | Docs-as-Code is infrastructure for your AI toolchain. Bausteinsicht is now open source: architecture-as-code with draw.io and LLM-friendly JSON models. |
| description | twitter:description | Docs-as-Code is infrastructure for your AI toolchain. Bausteinsicht is now open source. |
| tags | **blog.json** (record) | docToolchain, Software Architecture, GenAI, Open Source |
| tags | article | DocToolchain, Software Architecture, Docs-as-Code, GenAI, Open Source |

### bettercode-panel-ki

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Panel-Diskussion bei betterCode Modern Architecture 2026: CNC-Analogie, Senior/Junior-Produktivität mit KI und autonome Agenten — mit Ingo Eichhorst und Ferdinand Adé. |
| description | meta description, JSON-LD | KI in der Softwarearchitektur: CNC-Fräsen-Analogie, Senior/Junior-Produktivität und autonome Agenten. Panel-Diskussion bei betterCode Modern Architecture 2026. |
| description | og:description | KI in der Softwarearchitektur: CNC-Fräsen-Analogie, Senior/Junior-Produktivität und autonome Agenten. Panel bei betterCode Modern Architecture 2026. |
| tags | **blog.json** (record) | Software Architecture |
| tags | article | Software Architektur, KI, Agentic Coding, Panel |

### claude-code-raspberry

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | Claude Code auf dem Raspberry Pi 🍓 |
| title | <title>, og:title, twitter:title, JSON-LD, blog.json | Claude Code auf dem Raspberry Pi |
| description | **blog.json** (record) | Claude Code auf dem Raspberry Pi installiert, Netzwerk gescannt, Shelly-Geräte gefunden. Dann eine Debatte über Dämmerungszeiten - Claude hat gewonnen. Ich schulde Claude ein Bier. |
| description | meta description, og:description, twitter:description | Claude Code auf dem Raspberry Pi - Netzwerk scannen, Shelly-Geräte finden und eine Debatte über Dämmerungszeiten |
| tags | **blog.json** (record) | Agentic Coding |
| tags | article | AI, Raspberry Pi, Home Automation |
| image | **hero** (record) | images/blog/claude-code-raspberry.svg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### closed-loop-coding

| Field | Source | Value |
|---|---|---|
| date | **decision** (record) | 2026-03-19 |
| date | article date | 2026-03-18 |
| tags | **blog.json** (record) | Software Architecture, GenAI, Eichhorst's Principle |
| tags | article | AI, Software Engineering, Testing |
| image | **hero** (record) | images/blog/linkedin/closed-loop-coding.png |
| image | og:image | images/ralf-mueller.jpg |

### code-is-worthless

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | Your Code Is Worthless: What Actually Protects Your Business in the AI Age |
| title | <title>, og:title, twitter:title | Your Code Is Worthless |
| description | **blog.json** (record) | AI kann 80% Deines sorgfältig gehüteten Codes in Tagen nachbauen. Was schützt Dein Geschäft wirklich? Network Effects, proprietäre Daten, operative Exzellenz und Kundenvertrauen. |
| description | meta description, og:description, twitter:description | What actually protects your business in the AI age when code becomes a commodity |
| tags | **blog.json** (record) | Opinion |
| tags | article | AI, Business, Strategy |
| image | **hero** (record) | images/blog/linkedin/code-is-worthless.jpg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### correction-loop

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | An LLM reconstructed the docs of a 43,000-line codebase. When the verification failed, the fix was not a better prompt. The AI rewrote the rules it works by. A correction loop, not a prompt. |
| description | og:description, JSON-LD | An LLM reconstructed the docs of a 43,000-line codebase. When the verification failed, the fix was not a better prompt. The AI rewrote the rules it works by. |

### dacli-llm-tool

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | 5 LLMs Tested the New Tool. Their Verdict Is Clear. |
| title | <title>, og:title, twitter:title | 5 LLMs Tested the New Tool |
| title | JSON-LD, blog.json | 5 LLMs tested the new tool. Their verdict is clear. |
| description | **blog.json** (record) | dacli: Ein CLI-Tool das LLMs strukturierten Zugang zu Dokumentation gibt - wie LSP für Code. Hierarchische Navigation, Relevanz-Suche, programmatische Bearbeitung. |
| description | meta description, og:description, twitter:description | dacli - A CLI tool providing LLMs with structured access to documentation |
| tags | **blog.json** (record) | Documentation, Agentic Coding |
| tags | article | dacli, AI, Documentation, Tools |
| image | **hero** (record) | images/blog/linkedin/dacli-llm-tool.jpg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### dark-factory-dialog-video

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | I handed my slides and transcript to Claude Code and let it write a dialogue: Martin tells Lena over coffee what my German talk was about, now in English with its own script and slides. The core idea: whether a dark factory makes sense is decided by the risk class of your software. |
| description | meta description, og:description, twitter:description, JSON-LD | An AI-built dialogue video retells my German talk on dark factories in English: whether a dark factory makes sense is decided by the risk class of your software. |

### devcontainer-claude

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Agentic Coding |
| tags | article | AI, DevContainer, Claude Code |
| image | **hero** (record) | images/blog/linkedin/devcontainer-claude.jpg |
| image | og:image | images/ralf-mueller.jpg |

### dhl-fallback

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Als Fallback gewählt wird der Laden, der samstags um 13 Uhr schließt, statt der Packstation um die Ecke. Diesen Fehler sehe ich in Architektur-Reviews oft: Die Fallback-Reihenfolge richtet sich nach der Bequemlichkeit des Aufrufers, nicht nach der Recovery Time des Empfängers. |
| description | meta description, og:description, JSON-LD | DHL hat mir vorgeführt, was ich in Architektur-Reviews oft sehe: Die Fallback-Reihenfolge dient dem Aufrufer. Die Packstation hätte eine Recovery Time von Minuten gehabt, der Laden hat zwei Tage. |

### digital-independence-day

| Field | Source | Value |
|---|---|---|
| image | **hero** (record) | images/blog/linkedin/digital-independence-day.jpg |
| image | blog.json | images/blog/linkedin/digital-independence-day.png |

### docs-as-code-training

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Documentation, Software Architecture |
| tags | article | Documentation, Training, docToolchain |
| image | **hero** (record) | images/blog/linkedin/docs-as-code-training.jpg |
| image | og:image | images/ralf-mueller.jpg |

### doctoolchain-rb

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | 🔄 docToolchain rb — Documentation Reborn for the AI Age |
| title | <title>, og:title, twitter:title | docToolchain rb - Documentation for the AI Age |
| title | JSON-LD, blog.json | docToolchain rb - Documentation reborn for the AI age |
| description | **blog.json** (record) | Nach 8 Jahren Docs-as-Code: Dokumentation muss jetzt zwei Zielgruppen bedienen - Menschen UND KI-Systeme. Die Frage ist nicht mehr 'Wie schreiben wir Docs?' sondern 'Wie wird KI unsere Docs lesen?' |
| description | meta description, og:description, twitter:description | docToolchain rb - Documentation reborn for the AI age |
| tags | **blog.json** (record) | Documentation |
| tags | article | docToolchain, AI, Documentation |
| image | **hero** (record) | images/blog/linkedin/doctoolchain-rb.jpg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### eichhorst-correction-radius

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Software Architecture, GenAI, Eichhorst's Principle |
| tags | article | Software Architecture, AI, Eichhorst's Principle |

### eichhorst-language-choice

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Software Architecture, GenAI, Eichhorst's Principle |
| tags | article | Software Architecture, AI, Eichhorst's Principle |

### eichhorst-noiseless-channel

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Software Architecture, GenAI, Eichhorst's Principle |
| tags | article | Software Architecture, AI, Eichhorst's Principle |

### eichhorst-purpose-vs-task

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Software Architecture, GenAI, Eichhorst's Principle |
| tags | article | Software Architecture, AI, Eichhorst's Principle |

### eichhorsts-principle

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Software Architecture, GenAI, Eichhorst's Principle |
| tags | article | AI, Software Engineering, Theory |
| image | **hero** (record) | images/blog/linkedin/eichhorsts-principle.png |
| image | og:image | images/ralf-mueller.jpg |

### elfi-brownfield-project

| Field | Source | Value |
|---|---|---|
| description | **meta description** (record) | The Provider published a method for recovering the theory of an undocumented codebase. He thinks it is new. Elfi has been running it on him for five years. He is a brownfield project. |
| description | og:description, JSON-LD | The Provider published a method for recovering the theory of an undocumented codebase. He thinks it is new. Elfi has been running it on him for five years. |

### elfi-docs-as-code

| Field | Source | Value |
|---|---|---|
| description | **meta description** (record) | Elfi explains why LLM assistants need documentation: they start fresh every day like goldfish with compute budgets. Cats never had this problem. |
| description | og:description, twitter:description, JSON-LD | Elfi explains why LLM assistants need documentation: they start fresh every day like goldfish with compute budgets. |

### elfi-what-i-hear

| Field | Source | Value |
|---|---|---|
| description | **meta description** (record) | A cat keeps one ear free for the signals worth hearing. Most developers mute every channel and then complain when the real signal arrives. Elfi explains. |
| description | og:description, JSON-LD | A cat keeps one ear free for the signals worth hearing. Most developers mute every channel and then complain when the real signal arrives. |

### four-kinds-of-hard

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | I built a PowerPoint generator an AI drives through python-pptx. The interesting part was cataloguing what stays hard, and noticing that "hard" comes in four different flavors. A bigger model fixes almost none of them. |
| description | meta description, og:description, JSON-LD | I built a PowerPoint generator an AI drives through python-pptx. The interesting part: 'hard' comes in four different flavors, and a bigger model fixes almost none of them. |
| tags | **blog.json** (record) | Agentic Coding, GenAI, LLM |
| tags | article | Agentic Coding, GenAI, LLM, PowerPoint |

### gpt-image-2-switch

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Same prompt, same references, same character description. The only variable was the image model. Top row gpt-image-1.5, bottom row gpt-image-2. Character consistency caught up, composition got more deliberate, and I switched the default in my image-generation skill. |
| description | meta description, og:description, JSON-LD | Same prompt, same references, same character description. The only variable was the image model. A side-by-side of gpt-image-1.5 and gpt-image-2 on the same brief. |
| tags | **blog.json** (record) | GenAI |
| tags | article | AI, Image Generation, OpenAI, Tooling |

### harness-inventory

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Most agentic coding rests on trust. The harness is what turns "it ran" into "I will deploy this". This is the full inventory of layers, what each catches, and what no harness can. |
| description | meta description, og:description, JSON-LD | Trust is good, verification is better. Every agentic-coding harness catches the easy things. The honest half is what no harness can. |

### hmze-semantic-anchors

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Semantic Anchors sind Begriffe, die Wissensinseln in LLMs aktivieren. "TDD London School" ersetzt 150 Zeilen Prompt — und ist wartbar. Zu Gast beim HMZE Beyond Vibe Coding Podcast. |
| description | meta description, og:description, JSON-LD | Semantic Anchors sind Begriffe, die Wissensinseln in LLMs aktivieren. Ein Wort ersetzt 150 Zeilen Prompt — und ist wartbar. |
| tags | **blog.json** (record) | Semantic Anchors |
| tags | article | Semantic Anchors, LLM, Agentic Coding, Podcast |

### ide-is-dead

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Agentic Coding, Opinion |
| tags | article | AI, Development Tools, Opinion |
| image | **hero** (record) | images/blog/linkedin/ide-is-dead.png |
| image | og:image | images/ralf-mueller.jpg |

### ki-vs-entwickler

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | KI vs. Entwickler - Eine andere Perspektive 🤔 |
| title | <title>, og:title, twitter:title | KI vs. Entwickler |
| title | JSON-LD, blog.json | KI vs. Entwickler - Eine andere Perspektive |
| description | **blog.json** (record) | 'KI halluziniert heute wie verrückt' → 'Entwickler erzeugen Bugs wie verrückt'. Beide Systeme haben Grenzen und produzieren Fehler - warum akzeptieren wir das bei Menschen, aber nicht bei KI? |
| description | meta description, og:description, twitter:description | KI vs. Entwickler - Warum unterschiedliche Maßstäbe für ähnliche Grenzen? |
| tags | **blog.json** (record) | Opinion |
| tags | article | AI, Development, Opinion |
| image | **hero** (record) | images/blog/linkedin/ki-vs-entwickler.jpg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### language-bubble-llm

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | An LLM understands hundreds of languages equally well, yet on your question it hands you back only the world that matches your own language. A five-language experiment shows the bias sits in the raw generation, not only in search, and depends on the topic. |
| description | meta description, og:description, JSON-LD | An LLM understands hundreds of languages equally well, yet it hands your question back a world shaped by your own. An experiment in five languages makes the bias visible. |
| tags | **blog.json** (record) | LLM, GenAI |
| tags | article | LLM, GenAI, Bias, Cross-Lingual |

### llm-blind-spots

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Deprecated APIs, domain gaps, cross-file failures, and the meta-gap. What AI-generated tube radios teach us about AI-generated code. |
| description | meta description | 5 blind spots in coding LLMs: time gap, domain gap, context gap, structure gap, and the meta-gap. Why AI-generated code breaks like AI-generated tube radios. |
| tags | **blog.json** (record) | GenAI, LLM |
| tags | article | GenAI, LLM, Context Engineering |

### llms-kreativ

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | LLMs sind nicht kreativ - sie kopieren nur! 🤖 |
| title | <title>, og:title, twitter:title | LLMs und Kreativität |
| title | JSON-LD, blog.json | LLMs sind nicht kreativ - sie kopieren nur! |
| description | **blog.json** (record) | Thomas Mann hat genau das gemacht, was wir LLMs vorwerfen: Erfahrungen und Geschichten intelligent neu kombiniert. Sollten wir Kreativität neu definieren? |
| description | meta description, og:description, twitter:description | LLMs sind nicht kreativ - sie kopieren nur! Oder doch nicht? |
| tags | **blog.json** (record) | Opinion |
| tags | article | AI, Creativity, Philosophy |
| image | **hero** (record) | images/blog/linkedin/llms-kreativ.jpg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### mini-atam-review

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Software Architecture, Agentic Coding |
| tags | article | Software Architecture, AI, Testing |

### never-a-license-to-ask-for

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Copyright protects the form, never the knowledge, so there was never a license to ask for. What AI-generated work actually loses is the footnote, and the small voices lose it first. |
| description | meta description, og:description, twitter:description, JSON-LD | Models don't break copyright, they break the citation chain: what AI-generated work loses is the footnote, and the long tail loses it first. |

### pyramid-principle

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | New Semantic Anchor: Pyramid Principle |
| title | <title>, og:title, twitter:title | Semantic Anchor: Pyramid Principle |
| description | **blog.json** (record) | Semantic Anchors für effiziente LLM-Kommunikation: Statt langer Erklärungen einfach 'Pyramid Principle' sagen - aktiviert sofort BLUF, SCQ, MECE und mehr. |
| description | meta description, og:description, twitter:description | Semantic Anchors for efficient LLM communication: Instead of long explanations, just say 'Pyramid Principle' |
| tags | **blog.json** (record) | Semantic Anchors |
| tags | article | AI, Semantic Anchors, Communication |
| image | **hero** (record) | images/blog/linkedin/pyramid-principle.jpg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### raspberry-pi-llm

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | Can a Raspberry Pi 5 Run a Local LLM for Coding Assistance? |
| title | <title>, og:title, twitter:title | Raspberry Pi 5 + Local LLM |
| title | JSON-LD, blog.json | Can a Raspberry Pi 5 run a local LLM for coding assistance? |
| description | **blog.json** (record) | Experiment: Kann ein Raspberry Pi 5 lokale LLMs für Coding-Assistenz ausführen? Der Showstopper: 11.000 Token System-Prompt bei 5 tok/s = mehrere Minuten nur für den Input. |
| description | meta description, og:description, twitter:description | Can a Raspberry Pi 5 run a local LLM for coding assistance? An experiment. |
| tags | **blog.json** (record) | Agentic Coding |
| tags | article | AI, Raspberry Pi, LLM |
| image | **hero** (record) | images/blog/linkedin/raspberry-pi-llm.jpg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### risk-radar-community

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Agentic Coding |
| tags | article | AI, Risk Management, Open Source |
| image | **hero** (record) | images/blog/linkedin/risk-radar-community.png |
| image | og:image | images/ralf-mueller.jpg |

### risk-radar-runtime-modifier

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | LLM |
| tags | article | AI Security, Risk Assessment, LLM Agents |
| image | **hero** (record) | images/blog/linkedin/risk-radar-runtime-modifier.jpg |
| image | blog.json | images/blog/linkedin/risk-radar-runtime-modifier.png |

### risk-radar-skills

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Agentic Coding |
| tags | article | AI, Risk Management, Claude Code |
| image | **hero** (record) | images/blog/linkedin/risk-radar-skills.jpg |
| image | og:image | images/ralf-mueller.jpg |

### semantic-anchors-200

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | The Semantic Anchors catalog reached 200 anchors. Every community proposal runs through the Anchor Prior Test, and two of the last four came out with a different name: CERC is now spelled out, and the Boy Scout Rule lost its Uncle Bob qualifier. |
| description | meta description, og:description, twitter:description, JSON-LD | The Semantic Anchors catalog reached 200 anchors. Two of the last four community proposals came out of the Anchor Prior Test with a different name than they went in with. |

### semantic-anchors-catalog

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Katalog mit 21+ Semantic Anchors für Software-Architektur, Testing, Requirements, Entscheidungsfindung und Dokumentation. Open Source auf GitHub. |
| description | meta description, og:description, twitter:description | Semantic Anchors Catalog: 21+ anchors for software architecture, testing, requirements, decision-making, and documentation |
| tags | **blog.json** (record) | Semantic Anchors |
| tags | article | AI, Semantic Anchors, Open Source |
| image | **hero** (record) | images/blog/semantic-anchors-catalog.svg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### semantic-anchors-evaluation

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | We built a deterministic evaluation framework for Semantic Anchors. 193 questions, 63 anchors, under $25. No LLM judges another LLM. |
| description | meta description | Your LLM will be deprecated within two years. We built a deterministic evaluation framework for Semantic Anchors. 193 questions, 63 anchors, under $25. |
| tags | **blog.json** (record) | Semantic Anchors, Agentic Coding |
| tags | article | Semantic Anchors, AI Coding |

### semantic-anchors-six-months

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Six months in, the catalog has 147 entries and the community is now writing more anchors than I am. That was the plan. |
| description | meta description, og:description, JSON-LD | Six months of Semantic Anchors. 147 anchors in the catalog. The community is now writing more than I am. That was the plan. |

### semantic-anchors-video

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Semantic Anchors |
| tags | article | AI, Semantic Anchors, Video |
| image | **blog.json** (record) | images/blog/linkedin/semantic-anchors-video.jpg |
| image | og:image | images/ralf-mueller.jpg |
| imageAlt | **decision** (record) | Still from the video: Ralf stands in a vast library and watches Elfi the Ragdoll cat, who sits on a pile of books and reaches for a glowing book on the shelf. |

### semantic-anchors-webapp

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Semantic Anchors |
| tags | article | AI, Semantic Anchors, Open Source |
| image | **hero** (record) | images/blog/linkedin/semantic-anchors-webapp.png |
| image | og:image | images/ralf-mueller.jpg |

### semantic-anchors

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | Semantische Anker: Warum "TDD London School" besseren Code generiert als lange Erklärungen |
| title | <title>, og:title, twitter:title | Semantische Anker für LLMs |
| title | JSON-LD, blog.json | Semantische Anker: Warum 'TDD London School' besseren Code generiert als lange Erklärungen |
| description | **blog.json** (record) | LLMs machen Pattern-Completion, kein logisches Denken. Etablierte Begriffe wie 'TDD, London School' aktivieren relevante Trainingsmuster besser als lange Erklärungen. |
| description | meta description, og:description, twitter:description | Semantic Anchors - Warum etablierte Begriffe besseren Code generieren als lange Erklärungen |
| tags | **blog.json** (record) | Semantic Anchors, Theory |
| tags | article | AI, Semantic Anchors, TDD |
| image | **hero** (record) | images/blog/semantic-anchors.svg |
| image | og:image, twitter:image | images/ralf-mueller.jpg |

### semantic-contracts-live

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | 12 Contracts that cover a complete development workflow. Download them into your AGENTS.md. |
| description | meta description, JSON-LD | Semantic Contracts make vague terms precise. 12 Contracts cover a complete development workflow. Download them into your AGENTS.md. |
| tags | **blog.json** (record) | Semantic Anchors, Agentic Coding |
| tags | article | Semantic Anchors, AI Coding |

### semantic-contracts

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Semantic Anchors |
| tags | article | AI, Semantic Anchors |
| image | **hero** (record) | images/blog/linkedin/semantic-contracts.png |
| image | og:image | images/ralf-mueller.jpg |

### show-me-the-code

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Software Architecture, Agentic Coding |
| tags | article | AI, Software Architecture, Workflow |
| image | **hero** (record) | images/blog/linkedin/show-me-the-code.png |
| image | og:image | images/ralf-mueller.jpg |

### silent-substitution

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | A pull request asked why our anchor still points at Cockburn instead of newer Use-Case 2.0 and 3.0. We turned it into an experiment. The result was Claude Haiku confidently printing a "Use-Case 3.0" document whose body was pure Cockburn from 2001. No error, no hedge. This is the failure mode no one notices. |
| description | meta description, og:description, JSON-LD | A semantic anchor delivers only as far as the prior reaches. When the prior is thin, the model doesn't fail loudly. It substitutes silently, and the output looks correct. |
| tags | **blog.json** (record) | Semantic Anchors, LLM |
| tags | article | Semantic Anchors, LLM, Prompt Engineering, Use Cases |

### socratic-code-theory-recovery

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | How to recover the theory behind an existing codebase using an LLM as a structured Socratic interlocutor. Positioned against ArchAgent, Reversa, SoHF, and the Naur debate, with fact-checked references. |
| description | meta description | An independent assessment of Socratic Code-Theory Recovery: how to recover the theory behind an existing codebase using an LLM as a structured Socratic interlocutor, positioned against ArchAgent, Reversa, SoHF, MIND, and the Naur debate. |
| description | og:description, JSON-LD | An independent assessment of Socratic Code-Theory Recovery: how to recover the theory behind an existing codebase using an LLM as a structured Socratic interlocutor. |
| tags | **blog.json** (record) | Semantic Anchors, Brownfield, LLM |
| tags | article | Semantic Anchors, Brownfield, LLM, Research |

### socratic-method-anchor

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Semantic Anchors |
| tags | article | AI, Semantic Anchors |
| image | **hero** (record) | images/blog/linkedin/socratic-method-anchor.jpg |
| image | og:image | images/ralf-mueller.jpg |

### socratic-recovery-tutorial

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | A hands-on walkthrough of Socratic Code-Theory Recovery: recover the spec and architecture of an undocumented 43,000-line codebase, mark precisely what only a human can answer, and verify the result with independent reviews. |
| description | meta description | A hands-on walkthrough of Socratic Code-Theory Recovery: recover the spec and architecture of an undocumented legacy codebase, and get a precise list of what only a human can answer. |
| description | og:description, JSON-LD | A hands-on walkthrough: recover the spec and architecture of an undocumented legacy codebase, and get a precise list of what only a human can answer. |
| image | **hero** (record) | images/blog/socratic-recovery-hero.png |
| image | og:image, JSON-LD | images/blog/linkedin/socratic-code-theory-recovery.png |

### solid-semantic-anchor

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Semantic Anchors |
| tags | article | AI, Semantic Anchors, Video, SOLID |
| image | **blog.json** (record) | images/blog/linkedin/solid-semantic-anchor.jpg |
| image | og:image | images/ralf-mueller.jpg |
| imageAlt | **decision** (record) | Still from the video: the Open-Closed Principle as a diagram — a closed module with a padlock, and beside it the same module extended by a plugin. |

### tldr-semantic-anchor

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Semantic Anchors |
| tags | article | AI, Semantic Anchors |
| image | **hero** (record) | images/blog/linkedin/tldr-semantic-anchor.jpg |
| image | og:image | images/ralf-mueller.jpg |

### transcription-models-compared

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Eight transcription models compared, five via API and three local. Whisper's bad results came from its settings, not the model, and a two-witness pipeline with a referee keeps the workflow independent of any single vendor. |
| description | meta description, og:description, twitter:description, JSON-LD | Eight transcription models compared. Whisper's bad results came from its settings, not the model, and a two-witness pipeline keeps you vendor-independent. |

### unscharfe-fotos

| Field | Source | Value |
|---|---|---|
| title | **h1** (record) | Unscharfe Fotos? |
| title | <title>, og:title, JSON-LD, blog.json | Unscharfe Fotos? Wer hat eigentlich erlaubt, dass die KI urteilt? |
| description | **blog.json** (record) | Google Photos schlägt vor, unscharfe Fotos zu löschen. Solange die KI beschreibt, fühlt es sich harmlos an. Aber jetzt urteilt sie. |
| description | meta description, og:description, JSON-LD | Google Photos schlägt vor, unscharfe Fotos zu löschen. Wann ist die KI von beschreiben zu bewerten gewechselt? Und wer hat sie gefragt? |
| tags | **blog.json** (record) | GenAI, GDPR, Digital Independence |
| tags | article | KI, Datenschutz, Digitale Souveränität |

### uwe-arcade

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Uwe Frankes Agent macht aus einem Satz ein Klemmbaustein-Modell samt Bauanleitung. In Frankfurt habe ich live zugesehen: 35 Schritte, 281 Teile. Entscheidend ist, dass der Agent sein eigenes Ergebnis prüft und nachbessert. |
| description | meta description, og:description, JSON-LD | Uwe Frankes Agent macht aus einem Satz ein baubares Klemmbaustein-Modell samt Bauanleitung und prüft sein Ergebnis selbst. Live-Demo in Frankfurt: ein 80er-Jahre-Arcade-Automat. |
| tags | **blog.json** (record) | GenAI, Agentic Coding |
| tags | article | KI, Agentic Coding |

### vacuum-cleaner-duck-typing

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Opinion |
| tags | article | Philosophy, Programming |
| image | **hero** (record) | images/blog/linkedin/vacuum-cleaner-duck-typing.png |
| image | og:image | images/ralf-mueller.jpg |

### vibe-coding-risk-radar

| Field | Source | Value |
|---|---|---|
| tags | **blog.json** (record) | Agentic Coding, Theory |
| tags | article | AI, Risk Management, Vibe Coding |
| image | **hero** (record) | images/blog/linkedin/vibe-coding-risk-radar.jpg |
| image | og:image | images/ralf-mueller.jpg |

### yegge-heresy

| Field | Source | Value |
|---|---|---|
| description | **blog.json** (record) | Steve Yegge calls them heresies: wrong beliefs that live in your docs and code, and that every new agent reads back in. They use the same mechanism as Semantic Anchors, pointed the other way. A fresh session doesn't cure them. |
| description | meta description, og:description, twitter:description, JSON-LD | Steve Yegge calls them heresies: wrong beliefs that live in your docs and code, and that every new agent reads back in. They use the same mechanism as Semantic Anchors, pointed the other way. |

