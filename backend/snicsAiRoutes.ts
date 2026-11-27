import express, { type Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { requireSupabaseOperator, type RawBodyRequest } from './commandGateway.ts';

const analyzeRequestSchema = z.object({
  task: z.enum([
    'full_analysis',
    'extract_entities',
    'timeline',
    'summary',
    'control_audit',
    'contradictions',
    'convert_pv',
    'convert_dossier_json',
    'convert_csv',
    'translate',
    'authorized_search',
  ]),
  targetLanguage: z.enum(['Français', 'Lingala', 'Kiswahili', 'English']).optional(),
  query: z.string().trim().max(400).optional(),
  documents: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(80),
        title: z.string().trim().min(1).max(200),
        date: z.string().trim().max(60).optional(),
        institution: z.string().trim().max(40).optional(),
        content: z.string().trim().min(10).max(15000),
      })
    )
    .min(1)
    .max(12),
});

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const SNICS_SYSTEM_INSTRUCTION = `Tu es le moteur opérationnel d'analyse, de contrôle et de conversion documentaire du Système National d'Information et de Coordination Sécuritaire (SNICS) de la République Démocratique du Congo (PNC – DGM – ANR – Justice).

RÈGLES JURIDIQUES ET DÉONTOLOGIQUES IMPÉRATIVES :
1. CITE TOUJOURS tes sources exactes : chaque élément extrait, fait chronologique, contrôle de conformité ou anomalie doit référencer le titre exact du document et un extrait textuel court fidèle dans "citations".
2. N'INVENTE JAMAIS de liens criminels, de culpabilité, de condamnations ou de faits absents des documents fournis.
3. DISTINGUE STRICTEMENT les statuts : une personne simplement mentionnée, dénoncée, suspectée ou entendue dans un procès-verbal NE DOIT JAMAIS être qualifiée de criminel ou de condamné.
4. NE PRODUIS JAMAIS d'accusation automatique. Présente les contradictions, doublons ou pièces manquantes comme des points de vérification humaine pour l'OPJ ou le magistrat habilité.
5. Si une information demandée n'apparaît pas dans les pièces fournies, indique-le explicitement sans extrapoler.`;

export const snicsAiRouter = express.Router();

snicsAiRouter.post(
  '/analyze-document',
  requireSupabaseOperator,
  async (req: RawBodyRequest, res: Response) => {
    const parsed = analyzeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Requête d’analyse documentaire invalide.',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = createGeminiClient();
    } catch {
      res.status(503).json({
        error:
          "Le moteur d'analyse documentaire n'est pas encore activé (clé serveur GEMINI_API_KEY manquante dans Secrets).",
      });
      return;
    }

    const { task, targetLanguage, query, documents } = parsed.data;

    const docsBlock = documents
      .map(
        (doc, idx) =>
          `=== DOCUMENT ${idx + 1} ===\nID: ${doc.id}\nTITRE: ${doc.title}\nINSTITUTION: ${doc.institution || 'Non précisée'}\nDATE: ${doc.date || 'Non précisée'}\nCONTENU:\n${doc.content}`
      )
      .join('\n\n');

    const taskInstructions: Record<typeof parsed.data.task, string> = {
      full_analysis:
        'Effectue une analyse complète : synthèse factuelle, extraction des noms/dates/lieux, chronologie ordonnée, contrôles de cohérence et citations exactes.',
      extract_entities:
        'Extrais uniquement les personnes mentionnées (avec leur rôle explicite dans le texte : témoin, plaignant, suspect déclaré, agent), les dates exactes et les lieux cités.',
      timeline:
        'Reconstitue la chronologie stricte des événements datés présents dans les documents avec la source exacte de chaque événement.',
      summary:
        'Produis une synthèse claire, neutre et structurée des pièces fournies en rappelant le statut procédural exact.',
      control_audit:
        'Effectue un CONTRÔLE PROCÉDURAL ET DE CONFORMITÉ complet dans "controlFindings" : vérifie la présence des mentions essentielles (date, lieu, autorité, identités claires, références, cohérence temporelle), signale les contradictions, oublis ou incohérences à faire vérifier par l’OPJ.',
      contradictions:
        'Identifie uniquement les écarts factuels objectifs (dates divergentes, lieux contradictoires, identités en doublon) entre les documents pour vérification par un enquêteur, et renseigne controlFindings.',
      convert_pv:
        'CONVERTIS le contenu fourni en un Procès-Verbal administratif/policier structuré et propre dans "convertedOutput" (En-tête, Objet, Faits constatés chronologiquement, Personnes citées avec statut neutre, Pièces mentionnées, Signatures à apposer), sans rien inventer.',
      convert_dossier_json:
        'CONVERTIS les informations vérifiées du texte en fiche structurée JSON prête pour la Base Nationale SNICS dans "convertedOutput" (nom, postnom, prenom, dateNaissance, lieuNaissance, nationalite, alias, documentsIdentite, referencesProcedures, statutProceduralNeutre, resumeFactuel).',
      convert_csv:
        'CONVERTIS les entités, événements ou enregistrements extraits du document en tableau CSV propre (séparateur point-virgule, en-tête clair) dans "convertedOutput".',
      translate: `Traduis fidèlement le contenu principal des pièces vers : ${targetLanguage || 'Français'} dans "translatedText" et "convertedOutput", tout en conservant les termes juridiques exacts et les références.`,
      authorized_search: `Recherche exclusivement dans les pièces fournies les passages répondant à la requête suivante : "${query || ''}". Indique clairement si aucun passage ne correspond.`,
    };

    const prompt = `TÂCHE DEMANDÉE : ${taskInstructions[task]}
${query ? `REQUÊTE OPÉRATEUR : ${query}\n` : ''}${targetLanguage ? `LANGUE CIBLE : ${targetLanguage}\n` : ''}
PIÈCES À TRAITER :
${docsBlock}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: SNICS_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Synthèse neutre et factuelle fondée exclusivement sur les pièces.',
              },
              extractedEntities: {
                type: Type.OBJECT,
                properties: {
                  names: { type: Type.ARRAY, items: { type: Type.STRING } },
                  dates: { type: Type.ARRAY, items: { type: Type.STRING } },
                  places: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['names', 'dates', 'places'],
              },
              timeline: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    date: { type: Type.STRING },
                    event: { type: Type.STRING },
                    sourceTitle: { type: Type.STRING },
                  },
                  required: ['date', 'event', 'sourceTitle'],
                },
              },
              controlFindings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    severity: { type: Type.STRING },
                    checkName: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    sourceTitle: { type: Type.STRING },
                  },
                  required: ['severity', 'checkName', 'detail', 'sourceTitle'],
                },
              },
              contradictions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              duplicates: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              convertedOutput: {
                type: Type.STRING,
              },
              translatedText: {
                type: Type.STRING,
              },
              citations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    docTitle: { type: Type.STRING },
                    quote: { type: Type.STRING },
                  },
                  required: ['docTitle', 'quote'],
                },
              },
              safetyDisclaimer: {
                type: Type.STRING,
              },
            },
            required: [
              'summary',
              'extractedEntities',
              'timeline',
              'controlFindings',
              'contradictions',
              'duplicates',
              'citations',
              'safetyDisclaimer',
            ],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({ error: "Réponse vide du moteur d'analyse documentaire." });
        return;
      }

      const result = JSON.parse(rawText) as Record<string, unknown>;
      res.json({
        ...result,
        analyzedByOperator: req.operatorUser?.email || req.operatorUser?.uid || 'Opérateur',
        analyzedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('SNICS AI document analysis failed:', error);
      res.status(502).json({
        error:
          error instanceof Error
            ? `Erreur lors de l'analyse documentaire : ${error.message}`
            : "Erreur lors de l'analyse documentaire.",
      });
    }
  }
);

const chatTurnSchema = z.object({
  message: z.string().trim().min(1).max(8000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().max(8000),
      })
    )
    .max(30)
    .optional(),
  internalContextSummary: z.string().max(24000).optional(),
  portalMode: z.enum(['pnc', 'dgm', 'anr', 'super_admin']).optional(),
});

snicsAiRouter.post(
  '/ai-chat',
  requireSupabaseOperator,
  async (req: RawBodyRequest, res: Response) => {
    const parsed = chatTurnSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Message invalide pour l’assistant IA.' });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = createGeminiClient();
    } catch {
      res.status(503).json({
        error: "Le moteur conversationnel IA nécessite une clé serveur active.",
      });
      return;
    }

    const { message, history = [], internalContextSummary = '', portalMode = 'pnc' } = parsed.data;
    const systemInstruction = `Tu es l'Assistant IA Opérationnel SNICS (PNC · DGM · ANR · SICS ADMIN) en République Démocratique du Congo.
Tu dialogues de manière fluide, directe, précise et utile (en français par défaut, ou dans la langue demandée : lingala, kiswahili, anglais).
Tu as accès ci-dessous à l'état interne temps réel de l'espace actif (${portalMode.toUpperCase()}). Utilise ces détails réels pour répondre avec exactitude aux questions sur les SOS, suspects en fuite, enquêtes, dossiers criminels, mandats, contrôles frontaliers DGM, notes déclassifiées ANR, et services d'urgence.
Règles strictes : ne jamais inventer de faits ou numéros de dossier absents des données ; distinguer toujours suspect/personne recherchée d'un condamné définitif ; rester concis et structuré.

CONTEXTE INTERNE TEMPS RÉEL (${portalMode.toUpperCase()}) :
${internalContextSummary || 'Aucune donnée interne supplémentaire transmise.'}`;

    try {
      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        config: { systemInstruction },
        history: history.map((h) => ({
          role: h.role,
          parts: [{ text: h.text }],
        })),
      });

      const response = await chat.sendMessage({ message });
      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({ error: "Réponse vide de l'assistant IA." });
        return;
      }

      res.json({
        reply,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error('SNICS AI chat failed:', error);
      res.status(502).json({
        error:
          error instanceof Error
            ? `Erreur assistant IA : ${error.message}`
            : "Erreur lors de la réponse de l'assistant IA.",
      });
    }
  }
);

