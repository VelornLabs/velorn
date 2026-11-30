import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  Sparkles, Video, Image as ImageIcon, Music, RefreshCw, Loader2,
  ChevronLeft, ChevronRight, Play, Pause, Upload, X, Film, Search,
  FolderOpen, Wand2, Volume2, Mic, Clock, Settings, Terminal, ChevronDown, ChevronUp, PenLine, KeyRound,
  Copy,
} from 'lucide-react'
import { jsPDF } from 'jspdf'
import ImageAnnotationModal from './ImageAnnotationModal'
import ConfirmDialog from './ConfirmDialog'
import ApiKeyDialog from './ApiKeyDialog'
import AdEasyMode from './generate/AdEasyMode'
import BusinessAdCreator from './generate/BusinessAdCreator'
import UGCAdCreator from './generate/UGCAdCreator'
import MusicVideoEasyMode from './generate/MusicVideoEasyMode'
import ShortFilmEasyMode from './generate/ShortFilmEasyMode'
import WorkflowBrowser from './generate/WorkflowBrowser'
import WorkflowDetail from './generate/WorkflowDetail'
import TemplateDetail from './generate/TemplateDetail'
import {
  IMPORTED_WORKFLOWS_CHANGED_EVENT,
  IMPORTED_WORKFLOW_ID_PREFIX,
  getImportedManifestById,
  getImportedManifestByWorkflowId,
  getImportedManifests,
  getImportedWorkflowEntry,
  isImportedWorkflowId,
  loadImportedWorkflowsFromDisk,
} from '../config/importedWorkflowRegistry'
import { applyImportedWorkflowBindings } from '../services/importedWorkflowBindings'
import { validateApiWorkflow } from '../../electron/workflowApiGraph.mjs'
import { fetchComfyTemplateCatalog } from '../services/comfyTemplateCatalog'
import { importComfyTemplate, reimportImportedWorkflow } from '../services/templateImporter'
import { COMFY_PARTNER_KEY_CHANGED_EVENT } from '../services/comfyPartnerAuth'
import { getMusicBackend, getMusicCompletion, resolveMusicLength, MUSIC_DURATION_MIN, YUE2_AUTOMATIC_DURATION, YUE2_CUSTOM_DURATION_MAX } from '../services/musicGenerationModels.mjs'
import useComfyUI from '../hooks/useComfyUI'
import useAssetsStore from '../stores/assetsStore'
import useProjectStore from '../stores/projectStore'
import useTimelineStore from '../stores/timelineStore'
import useGenerationMonitorStore from '../stores/generationMonitorStore'
import { generationQueueOwner } from '../services/generationQueueStatus.mjs'
import { APPROVAL_WAIT_LABEL, useAwaitingSpendApproval } from '../services/spendApprovalWait.mjs'
import { useFrameForAIStore } from '../stores/frameForAIStore'
import { captureMcpContext, assertMcpContext } from '../services/mcpContext'
import { buildStagedGenerationSettings, createPreparedGenerationReviews, describeConditioningAudio,
  getPreparedFrameIdentity, getStagedGenerationMismatches, supportsExplicitGenerationDuration } from '../../electron/generationHandoff.mjs'
import { BUILTIN_WORKFLOW_PATHS } from '../config/workflowRegistry'
import { comfyui, validateCustomKeyframeWorkflow, validateCustomVideoWorkflow } from '../services/comfyui'
import { FLUX2_KLEIN_WORKFLOW_ID, modifyFlux2KleinWorkflow } from '../services/flux2KleinWorkflow.mjs'
import { buildPictureStarter, buildVideoStarter } from '../services/customWorkflowStarters.mjs'
import { buildReadyCut, scriptTimeBelongsInsideLine, trimOverlapsOnLayer } from '../utils/musicVideoPlacement.mjs'
import { runsWithoutPicture, splitPlaceFromReferences, switchOffUnusedPictureInputs } from '../services/customKeyframePlace.mjs'
import { findPlace, normalizePlaces, placeHint, placesBriefBlock, withPlacePicture } from '../services/musicVideoPlaces.mjs'
import { MINIMAX_H3_LOCAL_WORKFLOW_ID, modifyMinimaxH3LocalWorkflow, normalizeH3Quality, h3SizeFromPicture } from '../services/minimaxH3LocalWorkflow.mjs'
import {
  MINIMAX_H3_CLOUD_WORKFLOW_ID, MINIMAX_H3_LIP_SYNC_WORKFLOW_ID, h3CloudSeconds, h3LipSyncSeconds,
  modifyMinimaxH3CloudWorkflow, modifyMinimaxH3LipSyncWorkflow, normalizeH3CloudLevel,
} from '../services/minimaxH3CloudWorkflow.mjs'
import { convertCustomLibraryWorkflowToApi } from '../services/customWorkflowLibrary'
import { markPromptHandledByApp } from '../services/comfyPromptGuard'
import {
  GENERATION_COMPLETION_SOUND_CHANGED_EVENT,
  getGenerationCompletionSoundSettings,
  playGenerationCompletionSound,
} from '../services/generationCompletionSoundSettings'
import {
  getProjectFileUrl,
  importAsset,
  isElectron,
  loadProject as loadProjectFile,
  saveProject as saveProjectFile,
} from '../services/fileSystem'
import { canImportGifMedia, importGifAsset, isGifFilename } from '../services/gifImport'
import { enqueuePlaybackTranscode } from '../services/playbackCache'
import { enqueueProxyTranscode, isProxyPlaybackEnabled } from '../services/proxyCache'
import { formatCaptionCuesAsSrt, transcribeAsset } from '../services/captionTranscription'
import {
  buildYoloPlanFromScript,
  flattenYoloPlanVariants,
  parseStructuredDirectorScript,
} from '../utils/yoloPlanning'
import { extractVisualStyleNotes } from '../utils/musicVisualStyle'
import { checkWorkflowDependencies, buildMissingDependencyClipboardText, buildWorkflowDependencyReport } from '../services/workflowDependencies'
import { openApiWorkflowInComfyUi, openBundledWorkflowInComfyUi, openUiWorkflowInComfyUi } from '../services/workflowSetupManager'
import { useWorkflowSetupFlow } from '../hooks/useWorkflowSetupFlow'
import { useI18n } from '../i18n/I18nContext'
import {
  getComfyLauncherSnapshot,
  isComfyLauncherAvailable,
  restartComfyLauncher,
  startComfyLauncher,
  subscribeComfyLauncherState,
  waitForComfyLauncherState,
} from '../services/comfyLauncher'
import {
  GENERATE_WORKFLOW_CATALOG,
  getWorkflowManifestByWorkflowId,
} from '../config/generateWorkflowCatalog'
import {
  ACTIVE_JOB_STATUSES,
  CATEGORY_ORDER,
  CUSTOM_AD_KEYFRAME_WORKFLOW_ID,
  CUSTOM_GENERATE_IMAGE_WORKFLOW_ID,
  CUSTOM_GENERATE_VIDEO_WORKFLOW_ID,
  CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID,
  CUSTOM_MUSIC_VIDEO_WORKFLOW_ID,
  DIRECTOR_MODE_BETA_LABEL,
  GENERATED_ASSET_FOLDERS,
  GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID,
  HARDWARE_TIERS,
  NON_TERMINAL_JOB_STATUSES,
  SHOT_CATEGORIES,
  SEEDANCE_UGC_VIDEO_WORKFLOW_ID,
  WORKFLOWS,
  YOLO_AD_CAMERA_CHIP_OPTIONS,
  YOLO_AD_COMMERCIAL_BEAT_OPTIONS,
  YOLO_AD_ENERGY_OPTIONS,
  YOLO_AD_FORMAT_PRESETS,
  YOLO_AD_LOCAL_VIDEO_WORKFLOW_OPTIONS,
  YOLO_AD_PLATFORM_PRESETS,
  YOLO_AD_PROFILES,
  YOLO_AD_PROFILE_RUNTIME_OPTIONS,
  YOLO_AD_PRODUCT_VIEW_OPTIONS,
  YOLO_AD_REFERENCE_CONSISTENCY_OPTIONS,
  YOLO_AD_TALENT_MODE_OPTIONS,
  YOLO_CAMERA_PRESET_OPTIONS,
  YOLO_MUSIC_KEYFRAME_WORKFLOW_OPTIONS,
  YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS,
  YOLO_MUSIC_PROFILES,
  YOLO_QUEUE_CONFIRM_THRESHOLD,
  formatWorkflowHardwareRuntime,
  formatWorkflowTierSummary,
  getVideoDurationPresets,
  getWorkflowDisplayLabel,
  getWorkflowHardwareInfo,
  getWorkflowTierMeta,
} from '../config/generateWorkspaceConfig'
import {
  MUSIC_VIDEO_AUDIO_KIND_OPTIONS,
  MUSIC_VIDEO_CAMERA_MOVE_OPTIONS,
  MUSIC_VIDEO_CAST_ROLE_OPTIONS,
  MUSIC_VIDEO_ENERGY_OPTIONS,
  MUSIC_VIDEO_PERFORMANCE_MODE_OPTIONS,
  MUSIC_VIDEO_SCRIPT_TEMPLATE,
  MUSIC_VIDEO_SHOT_DEFAULTS,
  MUSIC_VIDEO_SHOT_WORKFLOW_ID,
  MUSIC_VIDEO_SHOT_SIZE_OPTIONS,
  MUSIC_VIDEO_STYLE_CARD_OPTIONS,
  VOCAL_EXTRACT_WORKFLOW_ID,
  clampMusicVideoShotLength,
  computeCoverageGaps,
  detectTimedLyricsFormat,
  estimateLyricLineStartSeconds,
  findLyricLineIndex,
  findTimedLyricLineByText,
  formatSecondsAsMMSS,
  getMusicVideoAudioKindOption,
  getMusicVideoShotTypeOption,
  normalizeCastSlug,
  normalizeMusicVideoShot,
  parseLyricLines,
  parseLyricsWithTags,
  parseTimedLyrics,
  parseTimeSpecToSeconds,
  resolveCastMembersFromNameList,
  resolveMusicVideoShotTypeFromText,
  splitCastNameList,
  findCastNamedInText,
} from '../config/musicVideoShotConfig'
import { TOPAZ_VIDEO_UPSCALE_WORKFLOW_ID } from '../config/topazVideoUpscaleConfig'
import {
  buildShortFilmVideoPrompt,
  ELEVENLABS_TTS_WORKFLOW_ID,
  SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID,
  SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS,
  SHORT_FILM_VIDEO_WORKFLOW_ID,
} from '../config/shortFilmConfig'

const MCP_MY_WORKFLOW_ID_PREFIX = 'my-workflow:'

function getMcpMyWorkflowLibraryId(workflowId = '') {
  const normalized = String(workflowId || '').trim()
  return normalized.startsWith(MCP_MY_WORKFLOW_ID_PREFIX)
    ? normalized.slice(MCP_MY_WORKFLOW_ID_PREFIX.length).trim()
    : ''
}

const CATEGORY_ICONS = { video: Video, image: ImageIcon, audio: Music }
const STORYBOARD_REFERENCE_WORKFLOW_IDS = new Set([
  FLUX2_KLEIN_WORKFLOW_ID,
  'image-edit',
  'nano-banana-2',
  'nano-banana-pro',
  GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID,
  CUSTOM_AD_KEYFRAME_WORKFLOW_ID,
  'image-edit-model-product',
  'seedream-5-lite-image-edit',
])
const DIRECTOR_SUBTABS = [
  {
    id: 'setup',
    label: '1. Setup',
    helper: 'Step 1: Structure, Quality, and Set References.',
  },
  {
    id: 'plan-script',
    label: '2. Script',
    helper: 'Step 2: define script/lyrics, then build your plan.',
  },
  {
    id: 'scene-shot',
    label: '3. Keyframes',
    helper: 'Step 3: review shots and create keyframe images.',
  },
  {
    id: 'video-pass',
    label: '4. Videos',
    helper: 'Step 4: create videos from keyframe images.',
  },
]

const EMPTY_CUSTOM_KEYFRAME_WORKFLOW = Object.freeze({
  name: '',
  jsonText: '',
  updatedAt: 0,
})

const COMFYSTUDIO_BRIDGE_SOURCE = 'comfystudio-comfyui-bridge'
const MUSIC_VIDEO_AGENT_PHASES = new Set([
  'intake',
  'song',
  'artist',
  'creative_direction',
  'director_plan',
  'keyframes',
  'videos',
  'edit',
  'review',
  'complete',
])
const EMPTY_COMFYSTUDIO_BRIDGE_STATUS = Object.freeze({
  state: 'unknown',
  installed: false,
  version: '',
  expectedVersion: '',
  targetDir: '',
  comfyRootPath: '',
  customNodesPath: '',
  message: 'Bridge status has not been checked yet.',
  error: '',
  restartRequired: false,
})

function normalizeMusicVideoAgentSession(value = {}) {
  const source = value && typeof value === 'object' ? value : {}
  const phase = MUSIC_VIDEO_AGENT_PHASES.has(String(source.phase || '').trim())
    ? String(source.phase).trim()
    : 'intake'
  const normalizeTextList = (items, maxItems = 50) => (
    Array.isArray(items)
      ? items.map((item) => String(item || '').trim()).filter(Boolean).slice(0, maxItems)
      : []
  )
  return {
    phase,
    title: String(source.title || '').trim().slice(0, 120),
    goal: String(source.goal || '').trim().slice(0, 1000),
    summary: String(source.summary || '').trim().slice(0, 4000),
    nextQuestion: String(source.nextQuestion || '').trim().slice(0, 1000),
    decisions: normalizeTextList(source.decisions),
    approvals: normalizeTextList(source.approvals),
    notes: normalizeTextList(source.notes, 100),
    updatedAt: Number(source.updatedAt) || 0,
  }
}

function normalizeTemplateSearchText(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function compactTemplateSearchText(value) {
  return normalizeTemplateSearchText(value).replace(/\s+/g, '')
}

function scoreTemplateMatch(template, query) {
  const normalizedQuery = normalizeTemplateSearchText(query)
  const compactQuery = compactTemplateSearchText(query)
  if (!normalizedQuery && !compactQuery) return 0

  const normalizedName = normalizeTemplateSearchText(template?.name)
  const normalizedTitle = normalizeTemplateSearchText(template?.title)
  const normalizedCategory = normalizeTemplateSearchText(template?.categoryLabel)
  const normalizedTags = normalizeTemplateSearchText((template?.tags || []).join(' '))
  const normalizedModels = normalizeTemplateSearchText((template?.models || []).join(' '))
  const haystack = [normalizedName, normalizedTitle, normalizedCategory, normalizedTags, normalizedModels]
    .filter(Boolean)
    .join(' ')
  const compactName = compactTemplateSearchText(template?.name)
  const compactTitle = compactTemplateSearchText(template?.title)
  const compactHaystack = compactTemplateSearchText(haystack)

  if (normalizedName === normalizedQuery || normalizedTitle === normalizedQuery) return 1000
  if (compactName === compactQuery || compactTitle === compactQuery) return 950
  if (normalizedName.includes(normalizedQuery) || normalizedTitle.includes(normalizedQuery)) return 800
  if (compactName.includes(compactQuery) || compactTitle.includes(compactQuery)) return 760

  const tokens = normalizedQuery.split(' ').filter(Boolean)
  if (tokens.length > 0) {
    const matched = tokens.filter((token) => haystack.includes(token) || compactHaystack.includes(token)).length
    if (matched === tokens.length) return 600 + matched
    if (matched > 0) return 250 + matched
  }

  return 0
}

function resolveComfyTemplateFromCatalog(templates = [], query = '') {
  const scored = templates
    .map((template) => ({ template, score: scoreTemplateMatch(template, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (b.template?.usage || 0) - (a.template?.usage || 0))
  return scored[0]?.template || null
}

function normalizeCustomKeyframeWorkflow(value) {
  if (!value || typeof value !== 'object') return { ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW }
  return {
    name: String(value.name || '').trim(),
    jsonText: String(value.jsonText || ''),
    updatedAt: Number(value.updatedAt) || 0,
  }
}

function normalizeComfyStudioBridgeStatus(value) {
  if (!value || typeof value !== 'object') return { ...EMPTY_COMFYSTUDIO_BRIDGE_STATUS }
  const state = String(value.state || (value.installed ? 'installed' : 'not_installed') || 'unknown').trim()
  return {
    ...EMPTY_COMFYSTUDIO_BRIDGE_STATUS,
    ...value,
    state: state || 'unknown',
    installed: Boolean(value.installed),
    version: String(value.version || ''),
    expectedVersion: String(value.expectedVersion || ''),
    targetDir: String(value.targetDir || ''),
    comfyRootPath: String(value.comfyRootPath || ''),
    customNodesPath: String(value.customNodesPath || ''),
    message: String(value.message || value.error || EMPTY_COMFYSTUDIO_BRIDGE_STATUS.message),
    error: String(value.error || ''),
    restartRequired: Boolean(value.restartRequired),
  }
}

const SINGLE_VIDEO_WORKFLOW_IDS = new Set([
  'wan22-i2v',
  'ltx23-i2v',
  'ltx23-ia2v',
  SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID,
  'frame-interpolation',
  'kling-o3-i2v',
  'grok-video-i2v',
  'vidu-q2-i2v',
  MUSIC_VIDEO_SHOT_WORKFLOW_ID,
  CUSTOM_MUSIC_VIDEO_WORKFLOW_ID,
  CUSTOM_GENERATE_VIDEO_WORKFLOW_ID,
])

const WORKFLOW_RUNTIME_GROUPS = Object.freeze({
  local: Object.freeze({
    id: 'local',
    label: 'Local',
    helper: 'Runs on your GPU through local ComfyUI.',
  }),
  cloud: Object.freeze({
    id: 'cloud',
    label: 'Cloud',
    helper: 'Uses ComfyUI partner-node credits.',
  }),
})

function isSingleVideoWorkflowId(workflowId = '') {
  return SINGLE_VIDEO_WORKFLOW_IDS.has(String(workflowId || '').trim())
}

const YOLO_AD_STAGE_TIER_OPTIONS = Object.freeze({
  local: Object.freeze([
    { id: 'low', label: 'Low VRAM' },
    { id: 'quality', label: 'Quality' },
  ]),
  cloud: Object.freeze([
    { id: 'low', label: 'Low Cost' },
    { id: 'quality', label: 'Quality' },
  ]),
})

const DIRECTOR_VIDEO_FPS_OPTIONS = Object.freeze([24, 25, 30])
const IMAGE_RESOLUTION_PRESET_GROUPS = Object.freeze({
  standard: Object.freeze([
    { id: 'landscape_720', label: '720p Landscape', width: 1280, height: 720 },
    { id: 'landscape_1080', label: '1080p Landscape', width: 1920, height: 1080 },
    { id: 'portrait_720', label: '720p Portrait', width: 720, height: 1280 },
    { id: 'portrait_1080', label: '1080p Portrait', width: 1080, height: 1920 },
    { id: 'square_1k', label: 'Square 1K', width: 1024, height: 1024 },
  ]),
  enhanced: Object.freeze([
    { id: 'landscape_720', label: '720p Landscape', width: 1280, height: 720 },
    { id: 'landscape_1080', label: '1080p Landscape', width: 1920, height: 1080 },
    { id: 'portrait_720', label: '720p Portrait', width: 720, height: 1280 },
    { id: 'portrait_1080', label: '1080p Portrait', width: 1080, height: 1920 },
    { id: 'square_1k', label: 'Square 1K', width: 1024, height: 1024 },
    { id: 'square_2k', label: 'Square 2K', width: 2048, height: 2048 },
  ]),
  gptImage2: Object.freeze([
    { id: 'landscape_4k', label: '4K Landscape', width: 3840, height: 2160 },
    { id: 'landscape_2k', label: '2K Landscape', width: 2048, height: 1152 },
    { id: 'landscape_3x2', label: '3:2 Landscape', width: 1536, height: 1024 },
    { id: 'square_1k', label: 'Square 1K', width: 1024, height: 1024 },
    { id: 'square_2k', label: 'Square 2K', width: 2048, height: 2048 },
    { id: 'portrait_2x3', label: '2:3 Portrait', width: 1024, height: 1536 },
    { id: 'portrait_2k', label: '2K Portrait', width: 1152, height: 2048 },
    { id: 'portrait_4k', label: '4K Portrait', width: 2160, height: 3840 },
  ]),
})

const DIRECTOR_SCRIPT_TEMPLATE = `Scene 1: Neon Arrival
Scene context: Futuristic transit terminal, blue and coral neon, reflective black tile, premium cinematic sneaker ad.

Shot 1:
Ad beat: hook
Product mode: hero
Talent mode: lifestyle model
Shot type: Wide shot
Keyframe prompt: Wide shot of the model stepping through sliding glass doors into a futuristic transit terminal, blue and coral neon reflecting across glossy black tile, coral-and-cream sneaker clearly visible.
Motion prompt: Starting from this exact keyframe, the model takes 2 confident steps forward while neon reflections slide across the floor. Keep the sneaker, outfit, and terminal lighting consistent.
Camera: Gentle backward tracking shot
Text overlay: Step into the future.
Duration: 3

Shot 2:
Ad beat: demo
Product mode: macro detail
Talent mode: none
Shot type: Close-up
Keyframe prompt: Close-up of the sneaker landing on reflective black tile, sharp product detail, dramatic neon reflections, premium commercial lighting.
Motion prompt: Starting from this exact close-up, the foot lands fully and rolls forward slightly while reflections shimmer across the tile surface.
Camera: Locked close-up with subtle micro push-in
Duration: 2

Shot 3:
Ad beat: end card
Product mode: packaging
Talent mode: none
Shot type: Locked packshot
Keyframe prompt: Clean hero product packshot on reflective black tile with neon edge light and generous negative space.
Motion prompt: Hold steady for a clean final brand impression.
Camera: Locked packshot
End card: ComfySneak, FutureStep Runner, Shop now, comfysneak.example
Duration: 3`

const GENERATION_QUEUE_STORAGE_KEY = 'generate-workspace-generation-queue'
const PERSISTED_GENERATION_QUEUE_LIMIT = 100
const RECOVERABLE_JOB_STATUSES = new Set(['queued', 'uploading', 'configuring', 'queuing', 'running', 'saving', 'paused'])

async function copyTextToClipboard(text) {
  if (navigator?.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = String(text || '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.focus()
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

function buildGenerationErrorTroubleshootingHints(errorText = '') {
  const text = String(errorText || '')
  const lower = text.toLowerCase()
  const hints = []

  const looksLikeQwenAsr = (
    lower.includes('unifiedasrtranscribenode')
    || lower.includes('qwen3asr')
    || lower.includes('tts-audio-suite')
    || lower.includes('caption transcription')
  )

  if (looksLikeQwenAsr) {
    hints.push('This reached the Caption Transcription (Qwen ASR) workflow and failed inside ComfyUI, not inside the Music Video planner.')
    hints.push('Open the bundled caption_qwen_asr_transcription.json workflow in ComfyUI and run it there to debug the local Python/node/model environment.')
  }

  if (lower.includes('check_model_inputs') && lower.includes('missing 1 required positional argument')) {
    hints.push('The check_model_inputs error points to a Qwen3-ASR / transformers compatibility problem in the ComfyUI Python environment.')
  }

  if (lower.includes('node') && lower.includes('not found')) {
    hints.push('If this happened after installing nodes, restart ComfyUI and re-check Workflow Setup so ComfyUI reloads the new node classes.')
  }

  return hints
}

function buildGenerationErrorClipboardText({
  errorText = '',
  hints = [],
  workflow = null,
  generationMode = '',
} = {}) {
  const lines = [
    'Velorn error report',
    `Timestamp: ${new Date().toISOString()}`,
  ]

  if (workflow?.id || workflow?.label) {
    lines.push(`Workflow: ${workflow?.label || workflow?.id} (${workflow?.id || 'unknown'})`)
  }
  if (generationMode) lines.push(`Mode: ${generationMode}`)

  lines.push('', 'Error:', String(errorText || '').trim() || '(empty)')

  if (Array.isArray(hints) && hints.length > 0) {
    lines.push('', 'Troubleshooting hints:')
    for (const hint of hints) lines.push(`- ${hint}`)
  }

  return lines.join('\n')
}

function formatCountLabel(count, singular, plural = `${singular}s`) {
  const value = Number(count) || 0
  return `${value} ${value === 1 ? singular : plural}`
}

function formatCreditsValue(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 'Unknown'
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(numeric)
}

const COMFY_CREDITS_PER_USD = 211

function formatUsdValue(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 'Unknown'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  }).format(numeric)
}

function formatUsdRangeFromCredits(estimatedCredits, multiplier = 1) {
  if (!estimatedCredits || typeof estimatedCredits !== 'object') return 'Unknown'
  const min = Number(estimatedCredits.min)
  const max = Number(estimatedCredits.max)
  if (!Number.isFinite(min) || !Number.isFinite(max)) return 'Unknown'
  const scaledMin = min * Math.max(0, Number(multiplier) || 0)
  const scaledMax = max * Math.max(0, Number(multiplier) || 0)
  const usdMin = scaledMin / COMFY_CREDITS_PER_USD
  const usdMax = scaledMax / COMFY_CREDITS_PER_USD
  if (Math.abs(usdMax - usdMin) < 1e-9) return `~${formatUsdValue(usdMin)}`
  return `~${formatUsdValue(usdMin)}-${formatUsdValue(usdMax)}`
}

function formatCreditsRange(estimatedCredits, multiplier = 1) {
  if (!estimatedCredits || typeof estimatedCredits !== 'object') return 'Unknown'
  const min = Number(estimatedCredits.min)
  const max = Number(estimatedCredits.max)
  if (!Number.isFinite(min) || !Number.isFinite(max)) return 'Unknown'
  const scaledMin = min * Math.max(0, Number(multiplier) || 0)
  const scaledMax = max * Math.max(0, Number(multiplier) || 0)
  if (Math.abs(scaledMax - scaledMin) < 1e-9) return `${formatCreditsValue(scaledMin)} credits`
  return `${formatCreditsValue(scaledMin)}-${formatCreditsValue(scaledMax)} credits`
}

function summarizeBlockingDependency(checkResult) {
  const workflowLabel = checkResult?.pack?.displayName
    || getWorkflowDisplayLabel(checkResult?.workflowId)
    || String(checkResult?.workflowId || 'workflow')

  const issues = []
  if ((checkResult?.missingNodes?.length || 0) > 0) {
    issues.push(formatCountLabel(checkResult.missingNodes.length, 'node'))
  }
  if ((checkResult?.missingModels?.length || 0) > 0) {
    issues.push(formatCountLabel(checkResult.missingModels.length, 'model'))
  }
  if (checkResult?.missingAuth) {
    issues.push('API key')
  }
  return `${workflowLabel} (${issues.join(', ') || 'requirements missing'})`
}

function buildDependencyResultMap(results = []) {
  const byWorkflow = {}
  for (const result of results) {
    const workflow = String(result?.workflowId || '').trim()
    if (!workflow) continue
    byWorkflow[workflow] = result
  }
  return byWorkflow
}

function getDependencyAggregateStatus(results = []) {
  if (!Array.isArray(results) || results.length === 0) return 'idle'
  if (results.some((result) => result?.hasPack && result?.hasBlockingIssues)) return 'missing'
  if (results.some((result) => result?.status === 'error')) return 'error'
  if (results.some((result) => result?.status === 'partial')) return 'partial'
  if (results.some((result) => result?.status === 'no-pack')) return 'no-pack'
  return 'ready'
}

function ensureAssetFolderPath(pathSegments = []) {
  const segments = (Array.isArray(pathSegments) ? pathSegments : [])
    .map((segment) => String(segment || '').trim())
    .filter(Boolean)

  if (segments.length === 0) return null

  let parentId = null
  for (const segment of segments) {
    const { folders = [], addFolder } = useAssetsStore.getState()
    if (typeof addFolder !== 'function') return parentId

    const segmentKey = segment.toLowerCase()
    let folder = folders.find((entry) => {
      const entryParentId = entry?.parentId || null
      const entryName = String(entry?.name || '').trim().toLowerCase()
      return entryParentId === parentId && entryName === segmentKey
    })

    if (!folder) {
      folder = addFolder({ name: segment, parentId })
    }

    parentId = folder?.id || parentId
  }

  return parentId
}

function normalizeProjectHandleKey(handle) {
  if (!handle) return ''
  if (typeof handle === 'string') {
    return handle.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
  }
  return handle
}

function areProjectHandlesSame(a, b) {
  if (!a || !b) return false
  const keyA = normalizeProjectHandleKey(a)
  const keyB = normalizeProjectHandleKey(b)
  return keyA === keyB
}

function snapshotGenerationAsset(asset) {
  if (!asset) return null
  return {
    id: asset.id,
    name: asset.name,
    type: asset.type,
    url: asset.url,
    path: asset.path,
    absolutePath: asset.absolutePath,
    isImported: asset.isImported,
    mimeType: asset.mimeType,
  }
}

function sanitizeProjectOriginForStorage(originProject) {
  if (!originProject) return null
  const path = typeof originProject.path === 'string'
    ? originProject.path
    : (typeof originProject.handle === 'string' ? originProject.handle : null)
  return {
    name: originProject.name || '',
    path,
    handle: path,
    created: originProject.created || null,
  }
}

function sanitizeAssetSnapshotForStorage(asset) {
  if (!asset) return null
  return {
    id: asset.id || null,
    name: asset.name || '',
    type: asset.type || '',
    path: asset.path || null,
    absolutePath: asset.absolutePath || null,
    url: asset.url && !String(asset.url).startsWith('blob:') ? asset.url : null,
    isImported: Boolean(asset.isImported),
    mimeType: asset.mimeType || '',
  }
}

function sanitizeGenerationJobForStorage(job) {
  if (!job?.id) return null
  const assetFields = job.sourceAssets?.assetFields && typeof job.sourceAssets.assetFields === 'object'
    ? Object.fromEntries(
      Object.entries(job.sourceAssets.assetFields)
        .map(([key, asset]) => [key, sanitizeAssetSnapshotForStorage(asset)])
        .filter(([, asset]) => Boolean(asset))
    )
    : null
  const sourceAssets = job.sourceAssets && typeof job.sourceAssets === 'object'
    ? {
      input: sanitizeAssetSnapshotForStorage(job.sourceAssets.input),
      reference1: sanitizeAssetSnapshotForStorage(job.sourceAssets.reference1),
      reference2: sanitizeAssetSnapshotForStorage(job.sourceAssets.reference2),
      audio: sanitizeAssetSnapshotForStorage(job.sourceAssets.audio),
      assetFields,
    }
    : null

  return {
    ...job,
    // Captured Files are session-owned and must not serialize as an empty object.
    // A recovered, not-yet-submitted frame job must be staged again.
    timelineFrameFile: undefined,
    originProject: sanitizeProjectOriginForStorage(job.originProject),
    sourceAssets,
    node: null,
  }
}

function normalizePersistedGenerationJob(job) {
  if (!job?.id || !RECOVERABLE_JOB_STATUSES.has(job.status)) return null
  const originProject = sanitizeProjectOriginForStorage(job.originProject)
  const hasPromptId = Boolean(job.promptId)
  const status = job.status === 'paused'
    ? 'paused'
    : 'queued'
  const assetFields = job.sourceAssets?.assetFields && typeof job.sourceAssets.assetFields === 'object'
    ? Object.fromEntries(
      Object.entries(job.sourceAssets.assetFields)
        .map(([key, asset]) => [key, sanitizeAssetSnapshotForStorage(asset)])
        .filter(([, asset]) => Boolean(asset))
    )
    : null

  return {
    ...job,
    originProject,
    sourceAssets: job.sourceAssets && typeof job.sourceAssets === 'object'
      ? {
        input: sanitizeAssetSnapshotForStorage(job.sourceAssets.input),
        reference1: sanitizeAssetSnapshotForStorage(job.sourceAssets.reference1),
        reference2: sanitizeAssetSnapshotForStorage(job.sourceAssets.reference2),
        audio: sanitizeAssetSnapshotForStorage(job.sourceAssets.audio),
        assetFields,
      }
      : null,
    status,
    progress: hasPromptId ? Math.max(Number(job.progress) || 0, 45) : 0,
    error: null,
    node: null,
    restoredFromLedger: true,
  }
}

function loadPersistedGenerationQueue() {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(GENERATION_QUEUE_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(normalizePersistedGenerationJob)
      .filter(Boolean)
      .slice(-PERSISTED_GENERATION_QUEUE_LIMIT)
  } catch (error) {
    console.error('Failed to load persisted generation queue:', error)
    return []
  }
}

function ensureProjectDataFolderPath(projectData, pathSegments = []) {
  const segments = (Array.isArray(pathSegments) ? pathSegments : [])
    .map((segment) => String(segment || '').trim())
    .filter(Boolean)

  if (segments.length === 0) {
    return { projectData, folderId: null }
  }

  const existingFolders = Array.isArray(projectData?.folders) ? [...projectData.folders] : []
  const nextFolderCounter = existingFolders.reduce((maxId, folder) => {
    const idNumber = String(folder?.id || '').match(/^folder-(\d+)$/)?.[1]
    return Math.max(maxId, Number(idNumber) || 0)
  }, 0) + 1
  const nextProject = {
    ...(projectData || {}),
    folders: existingFolders,
    folderCounter: Math.max(Number(projectData?.folderCounter) || 1, nextFolderCounter),
  }

  let parentId = null
  for (const segment of segments) {
    const segmentKey = segment.toLowerCase()
    let folder = nextProject.folders.find((entry) => {
      const entryParentId = entry?.parentId || null
      const entryName = String(entry?.name || '').trim().toLowerCase()
      return entryParentId === parentId && entryName === segmentKey
    })

    if (!folder) {
      folder = {
        id: `folder-${nextProject.folderCounter}`,
        name: segment,
        parentId,
        color: null,
        createdAt: new Date().toISOString(),
      }
      nextProject.folders.push(folder)
      nextProject.folderCounter += 1
    }

    parentId = folder?.id || parentId
  }

  return { projectData: nextProject, folderId: parentId }
}

async function appendAssetToProjectFile(projectHandle, asset, folderPathSegments = []) {
  const projectData = await loadProjectFile(projectHandle)
  if (!projectData) {
    throw new Error('Origin project file is unavailable')
  }

  const { projectData: projectWithFolders, folderId } = ensureProjectDataFolderPath(projectData, folderPathSegments)
  const persistedAsset = {
    ...asset,
    createdAt: asset.createdAt || new Date().toISOString(),
    folderId: asset.folderId ?? folderId,
    url: asset.isImported ? null : asset.url,
    playbackCacheUrl: undefined,
    proxyUrl: undefined,
  }
  const updatedProject = {
    ...projectWithFolders,
    assets: [persistedAsset, ...(Array.isArray(projectWithFolders.assets) ? projectWithFolders.assets : [])],
    modified: new Date().toISOString(),
  }

  await saveProjectFile(projectHandle, updatedProject)
  return persistedAsset
}

function getDirectorAngleShortToken(angle = '') {
  const normalized = String(angle || '').trim().toLowerCase()
  if (!normalized) return 'ANG'
  if (normalized.includes('over-the-shoulder') || normalized === 'ots') return 'OTS'
  if (normalized.includes('close')) return 'CU'
  if (normalized.includes('medium')) return 'MS'
  if (normalized.includes('wide') || normalized.includes('establish')) return 'WS'
  if (normalized.includes('low')) return 'LOW'
  if (normalized.includes('high')) return 'HIGH'
  if (normalized.includes('pov')) return 'POV'
  if (normalized.includes('track')) return 'TRK'
  if (normalized.includes('handheld')) return 'HAND'
  if (normalized.includes('eye')) return 'EYE'
  return slugifyNameToken(angle, { fallback: 'ANG', maxLength: 6 }).toUpperCase()
}

function getDirectorWorkflowShortToken(workflowId = '', stage = '') {
  if (stage === 'storyboard') return 'keyframe'
  switch (workflowId) {
    case 'ltx23-i2v':
      return 'ltx23'
    case 'wan22-i2v':
      return 'wan22'
    case 'kling-o3-i2v':
      return 'kling'
    case 'grok-video-i2v':
      return 'grok'
    case 'vidu-q2-i2v':
      return 'vidu'
    case MINIMAX_H3_LOCAL_WORKFLOW_ID:
      return 'h3_local'
    case MINIMAX_H3_CLOUD_WORKFLOW_ID:
      return 'h3_cloud'
    case MINIMAX_H3_LIP_SYNC_WORKFLOW_ID:
      return 'h3_lip_sync'
    case MUSIC_VIDEO_SHOT_WORKFLOW_ID:
      return 'ltx23_audio'
    case CUSTOM_MUSIC_VIDEO_WORKFLOW_ID:
      return 'custom_video'
    case SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID:
      return 'ltx23_dialogue'
    case 'nano-banana-2':
    case 'nano-banana-pro':
      return 'keyframe'
    case 'z-image-turbo':
    case FLUX2_KLEIN_WORKFLOW_ID:
      return 'keyframe'
    case 'grok-text-to-image':
      return 'keyframe'
    case 'seedream-5-lite-image-edit':
    case 'image-edit':
    case 'image-edit-model-product':
      return 'keyframe'
    default:
      return slugifyNameToken(workflowId || stage, { fallback: 'gen', maxLength: 12 })
  }
}

function buildDirectorAssetDisplayName(directorMeta, workflowId = '') {
  if (!directorMeta) return ''
  const sceneNumber = String(directorMeta?.sceneId || '').match(/\d+/)?.[0] || ''
  const shotNumber = String(directorMeta?.shotId || '').match(/\d+/)?.[0] || ''
  const sceneToken = sceneNumber ? `S${sceneNumber.padStart(2, '0')}` : slugifyNameToken(directorMeta?.sceneId, { fallback: 'S', maxLength: 8 }).toUpperCase()
  const shotToken = shotNumber ? `SH${shotNumber.padStart(2, '0')}` : slugifyNameToken(directorMeta?.shotId, { fallback: 'SH', maxLength: 8 }).toUpperCase()
  const angleToken = getDirectorAngleShortToken(directorMeta?.angle)
  const takeToken = `T${Math.max(1, Number(directorMeta?.take) || 1)}`
  const passType = String(directorMeta?.pass?.type || '')
  const passToken = (() => {
    if (!passType || passType === 'master') return ''
    if (passType === 'environmental_broll') return 'env'
    if (passType === 'detail_broll') return 'det'
    if (passType === 'alt_performance') return 'alt'
    return slugifyNameToken(passType, { fallback: '', maxLength: 8 })
  })()
  const workflowToken = getDirectorWorkflowShortToken(directorMeta?.workflowId || workflowId, directorMeta?.stage)

  // Ads (UGC / Business) are single-scene by nature, so drop the scene token and
  // lead with the shot. The shot number lives after "SH" in shotId (e.g. "S1_SH2"
  // -> "2"); the generic first-digit match used above grabs the scene number, which
  // is why every ad shot was coming out as SH01. Music video and short film keep the
  // scene token and their existing behavior untouched.
  if (directorMeta?.mode === 'ad') {
    const adShotNumber = String(directorMeta?.shotId || '').match(/sh(\d+)/i)?.[1] || ''
    const adShotToken = adShotNumber ? `SH${adShotNumber.padStart(2, '0')}` : shotToken
    return [adShotToken, angleToken, takeToken, passToken, workflowToken]
      .filter(Boolean)
      .join('_')
  }

  return [sceneToken, shotToken, angleToken, takeToken, passToken, workflowToken]
    .filter(Boolean)
    .join('_')
}

// Ad-mode (UGC / Business) folder names. The asset already lives under
// Generated/Images or Generated/Videos, so the folder is named after the model
// only — no "Director Mode beta Ad Video (…)" prefix — and with crisp names
// instead of the verbose display labels (e.g. "Seedance 2.0" rather than
// "Seedance 2.0 Reference to Video").
const AD_MODEL_FOLDER_NAMES = {
  'ltx23-i2v': 'LTX 2.3',
  'wan22-i2v': 'WAN 2.2',
  'seedance2-r2v': 'Seedance 2.0',
  'seedance2-mini-r2v': 'Seedance 2.0 Mini',
  'music-video-shot-ltx23': 'LTX 2.3 Lip Sync',
  'nano-banana-2': 'Nano Banana 2',
  'image-edit-model-product': 'Qwen Image Edit',
  'gpt-image-2-ugc-keyframe': 'GPT Image 2',
  'custom-ad-keyframe': 'Custom Workflow',
}

function getAdModelFolderName(workflowId = '') {
  const id = String(workflowId || '').trim()
  if (AD_MODEL_FOLDER_NAMES[id]) return AD_MODEL_FOLDER_NAMES[id]
  // Unknown ad model: clean the display label by dropping parenthetical tails.
  const label = String(getWorkflowDisplayLabel(id) || id || 'Workflow')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return label || 'Workflow'
}

function buildDirectorGeneratedFolderName(directorMeta, workflowId = '', mediaKind = '') {
  // Ad mode (UGC / Business): name the folder after the model only. Music video
  // and short film keep the MVC folder scheme below.
  if (directorMeta?.mode === 'ad') {
    return getAdModelFolderName(String(directorMeta?.workflowId || workflowId || '').trim())
  }
  if (!directorMeta || directorMeta?.mode !== 'music') return ''
  const normalizedWorkflowId = String(directorMeta?.workflowId || workflowId || '').trim()
  if (
    normalizedWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    || normalizedWorkflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
  ) {
    return 'MVC Custom Workflow'
  }

  const stage = String(directorMeta?.stage || '').trim()
  if (stage === 'storyboard' || mediaKind === 'image') return 'MVC Keyframes'
  if (stage === 'video' || mediaKind === 'video') return 'MVC Video'
  if (mediaKind === 'audio') return 'MVC Audio'
  return 'MVC'
}

function clampNumberValue(value, min, max, fallback) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.min(max, Math.max(min, numeric))
}

function parseAnglesInput(value) {
  if (Array.isArray(value)) {
    return value
      .map((entry) => String(entry || '').trim())
      .filter(Boolean)
      .slice(0, 8)
  }
  return String(value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 8)
}

function summarizeSceneText(value = '', fallback = '') {
  const lines = String(value || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length === 0) return String(fallback || '').trim()

  let candidate = lines[0]
  candidate = candidate.replace(/^(?:scene\s+\d+|sc\s*\d+|#\s*scene|\d+\.)\s*[:\-]?\s*/i, '').trim()
  if (!candidate && lines.length > 1) candidate = lines[1]

  const firstSentence = (candidate || lines[0]).split(/(?<=[.!?])\s+/)[0]
  const compact = String(firstSentence || '').replace(/\s+/g, ' ').trim()
  if (compact.length <= 140) return compact
  return `${compact.slice(0, 137)}...`
}

function stripFileExtension(value = '') {
  return String(value || '').replace(/\.[^/.]+$/, '')
}

function slugifyNameToken(value = '', options = {}) {
  const fallback = Object.prototype.hasOwnProperty.call(options, 'fallback')
    ? String(options.fallback || '')
    : 'item'
  const maxLength = Math.max(1, Number(options.maxLength) || 32)
  let normalized = String(value || '').trim()

  try {
    normalized = normalized.normalize('NFKD')
  } catch (_) {
    // Keep original if unicode normalization is unavailable.
  }

  const slug = normalized
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()

  if (!slug) return fallback
  return slug.slice(0, maxLength)
}

function buildAdReferenceStyleNotes({
  hasProduct = false,
  hasModel = false,
  productName = '',
  modelName = '',
  brandName = '',
  productDisplayName = '',
  palette = '',
  constraints = '',
  spokespersonRole = '',
  wardrobeNotes = '',
  formatLabel = '',
  platformLabel = '',
  consistency = 'medium',
} = {}) {
  if (!hasProduct && !hasModel && !brandName && !productDisplayName && !palette && !constraints && !spokespersonRole && !wardrobeNotes && !formatLabel && !platformLabel) return ''

  const notes = []
  if (brandName || productDisplayName) {
    notes.push(`Brand/product brief: ${[brandName, productDisplayName].filter(Boolean).join(' — ')}.`)
  }
  if (formatLabel) {
    notes.push(`Ad format: ${formatLabel}.`)
  }
  if (platformLabel) {
    notes.push(`Target platform: ${platformLabel}. Compose for this delivery shape and leave safe negative space for editor-added graphics.`)
  }
  if (palette) {
    notes.push(`Brand color palette: ${palette}. Use these colors consistently in lighting, backgrounds, wardrobe accents, and editor-added graphics.`)
  }
  if (constraints) {
    notes.push(`Required brand-graphic constraints for the editor stage: ${constraints}. Do not invent claims, captions, labels, or added typography inside generated frames.`)
  }
  if (hasProduct) {
    notes.push(
      `Use the product from the reference image${productName ? ` (${productName})` : ''}. Keep packaging shape, brand colors, logo placement, and label details consistent across all shots.`
    )
  }
  if (hasModel) {
    notes.push(
      `Use the same person from the model reference${modelName ? ` (${modelName})` : ''}. Keep facial identity, hairstyle, skin tone, body proportions, and wardrobe consistent in every shot.`
    )
  }
  if (spokespersonRole) {
    notes.push(`Spokesperson/model role: ${spokespersonRole}.`)
  }
  if (wardrobeNotes) {
    notes.push(`Wardrobe/identity notes: ${wardrobeNotes}.`)
  }
  if (hasProduct && hasModel) {
    notes.push('When both appear, keep the product scale natural in hand and preserve believable interaction between model and product.')
  }

  if (consistency === 'strict') {
    notes.push('Consistency mode: strict. Prioritize matching the references over adding stylistic variation.')
    notes.push('Identity lock: this must be the exact same person in every shot and take. No identity drift, no face morphing, no hairstyle changes, and no wardrobe swaps.')
  } else if (consistency === 'soft') {
    notes.push('Consistency mode: soft. Keep identity anchors but allow moderate styling changes between shots.')
  } else {
    notes.push('Consistency mode: medium. Balance identity consistency with natural cinematic variation.')
  }
  notes.push('Keyframe rule: render a single continuous frame per prompt (no split-screen, no collage, no storyboard grids).')

  return notes.join(' ')
}

const AD_VIDEO_NO_TEXT_GUARD = [
  'Clean natural product footage only.',
  'Preserve the first frame composition, subject identity, product shape, lighting, and camera setup.',
  'Animate only the described subject motion and camera motion.',
].join(' ')

function buildAdVideoPromptWithNoTextGuard(prompt = '', options = {}) {
  const bannedLinePattern = /(text\s*overlay|overlay\s*text|end\s*card|endcard|typograph|caption|subtitle|lower\s*third|title\s*card|cta|call\s*to\s*action|brand\/product\s*brief|required\s*brand-graphic|target\s*platform|editor-added|editor-native|commercial\s*beat|ad\s*format|safe\s*area)/i
  let cleaned = String(prompt || '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => part.trim())
    .filter((part) => part && !bannedLinePattern.test(part))
    .join(' ')
  for (const term of options.omitTerms || []) {
    const text = String(term || '').trim()
    if (!text) continue
    cleaned = cleaned.replace(new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '')
  }
  cleaned = cleaned
    .replace(/\b(?:advertisement|commercial|ad)\b/gi, 'product film')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return [cleaned, AD_VIDEO_NO_TEXT_GUARD].filter(Boolean).join(' ')
}

function stripUgcDialogueQuotes(value = '') {
  return String(value || '').trim().replace(/^["“”]+|["“”]+$/g, '').trim()
}

// Global (cross-project) cache of voice audition clips, keyed by ElevenLabs
// voice name -> base64 data URL. Lives in localStorage so it persists across
// projects and restarts; generated once via the Voiceover step.
const VOICE_PREVIEW_STORAGE_KEY = 'comfystudio-voice-previews-v1'

function readVoicePreviewCache() {
  if (typeof localStorage === 'undefined') return {}
  try {
    const parsed = JSON.parse(localStorage.getItem(VOICE_PREVIEW_STORAGE_KEY) || '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch (_) {
    return {}
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

function isSilentUgcDialogue(value = '') {
  return /^(?:no\s+spoken\s+line|no\s+spoken\s+dialogue|no\s+dialogue|silent)\b/i.test(stripUgcDialogueQuotes(value))
}

function extractUgcDialogueFromText(value = '') {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  if (!text) return ''
  const patterns = [
    /creator\s*dialogue\s*:\s*(.+?)(?=\s+(?:product\s*action|camera\s*mode|keyframe\s*prompt|motion\s*prompt|duration)\s*:|$)/i,
    /dialogue\s+cue\s+for\s+performance\s+timing\s*:\s*["“]([^"”]+)["”]/i,
    /spoken\s+dialogue\s+exactly\s*:\s*["“]([^"”]+)["”]/i,
    /(?:creator|spokesperson)\s+(?:says|speaks|lip-syncs)[^"“]*["“]([^"”]+)["”]/i,
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    const candidate = stripUgcDialogueQuotes(match?.[1] || '')
    if (candidate && !isSilentUgcDialogue(candidate)) return candidate
  }
  return ''
}

function extractUgcDialogueFromVariant(variant = {}) {
  const direct = stripUgcDialogueQuotes(variant?.dialogue || '')
  if (direct && !isSilentUgcDialogue(direct)) return direct
  const sources = [
    variant?.videoPrompt,
    variant?.prompt,
    variant?.angle,
    variant?.storyboardPrompt,
  ]
  for (const source of sources) {
    const candidate = extractUgcDialogueFromText(source)
    if (candidate) return candidate
  }
  return ''
}

function removeUgcDialogueFragments(value = '') {
  return String(value || '')
    .replace(/creator\s*dialogue\s*:\s*.+?(?=\s+(?:product\s*action|camera\s*mode|keyframe\s*prompt|motion\s*prompt|duration)\s*:|$)/gi, ' ')
    .replace(/dialogue\s+cue\s+for\s+performance\s+timing\s*:\s*["“][^"”]+["”]\.?/gi, ' ')
    .replace(/spoken\s+dialogue\s+exactly\s*:\s*["“][^"”]+["”]\.?/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

// UGC + LTX 2.3 ONLY. LTX 2.3 is audio-native: it generates the spoken audio
// (and lip motion) from its text prompt, so any sentence-like text in the prompt
// can get VOCALIZED by the creator. The UGC director-script "Scene context:" line
// carries marketing copy — an audience descriptor plus Hook / Core reason to care
// / Proof moment / CTA / Destination — and that copy is prepended to every shot's
// video prompt. The result: the creator says the real line and then keeps talking,
// reading the brief aloud (e.g. the line, then "...A lightweight face lotion that
// makes..."). This strips those marketing fields so LTX speaks only the shot's own
// dialogue line. It KEEPS the visual/identity fields (Product, Setting, Visual
// rules, Creator direction, Tone) and everything after the scene context (product
// action, talent mode, the dialogue cue, the motion beat, camera).
//
// Only ever invoked from the gated UGC-LTX branch in queueYoloVideoVariants, so
// Seedance, WAN 2.2, the music-video creator, short film, the Business creator,
// and keyframes are untouched. Each label match requires a FOLLOWING label (no
// `$` fallback) so a malformed/reordered scene context fails safe — it leaves the
// fragment rather than deleting the rest of the prompt. The quoted dialogue line
// itself is intentionally preserved: audio-native LTX needs it in the prompt to
// speak the line (the pre-existing removeUgcDialogueFragments does not strip a
// script-quoted line, which is what lets LTX say it at all).
function removeUgcSceneBriefFragments(value = '') {
  return String(value || '')
    // Marketing-copy fields LTX would otherwise speak as extra dialogue.
    .replace(/\b(?:hook|core\s+reason\s+to\s+care|reason\s+to\s+care|proof\s+moment|cta|call\s+to\s+action|destination)\s*:\s*.+?(?=\s+(?:product\s*action|product\s*mode|talent\s*mode|camera\s*mode|camera\s*direction|shot\s*type|keyframe\s*prompt|motion\s*prompt|duration|core\s+reason\s+to\s+care|reason\s+to\s+care|proof\s+moment|cta|call\s+to\s+action|destination|setting|visual\s+rules|creator\s+direction|tone|product)\s*:)/gi, ' ')
    // Audience descriptor that opens the scene context.
    .replace(/\bcreator-style\s+vertical\s+ugc\s+for\s+.+?(?=\s+product\s*:)/gi, 'Creator-style vertical UGC.')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function buildAdVideoNegativePrompt(baseNegativePrompt = '') {
  return [
    baseNegativePrompt,
    'text, typography, captions, subtitles, lower thirds, title card, end card text, overlay text, fake text, gibberish text, random letters, unreadable words, watermark, logo overlay, labels, price tag, UI text, handwriting, signage',
  ]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(', ')
}

const DIRECTOR_STYLE_NOTE_CONTAMINATION_PATTERNS = Object.freeze([
  /strict continuity:\s*same person identity,\s*same hairstyle,\s*same outfit colors and fit,\s*same coral\/pink sneaker with teal swoosh;\s*no logo\/color\/shape drift\.?/gi,
])

function sanitizeDirectorStyleNotesInput(value = '') {
  let cleaned = String(value || '')
  for (const pattern of DIRECTOR_STYLE_NOTE_CONTAMINATION_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ')
  }
  return cleaned.replace(/\s{2,}/g, ' ').trim()
}

function createYoloPlanSignature(payload = {}) {
  try {
    return JSON.stringify(payload)
  } catch (_) {
    return ''
  }
}

function formatReferenceConsistencyLabel(consistency = 'medium') {
  if (consistency === 'strict') return 'Strict'
  if (consistency === 'soft') return 'Soft'
  return 'Medium'
}

function getOwnTextFieldValue(source, key) {
  if (!source || typeof source !== 'object' || !Object.prototype.hasOwnProperty.call(source, key)) {
    return undefined
  }
  return source[key] == null ? '' : String(source[key])
}

function firstDefinedTextValue(...values) {
  const found = values.find((value) => value !== undefined && value !== null)
  return found == null ? '' : String(found)
}

function normalizeShotForScene(sceneId, shot, shotIndex, fallback = {}, options = {}) {
  const minDurationSeconds = Math.max(0.1, Number(options.minDurationSeconds) || 2)
  const maxDurationSeconds = Math.max(minDurationSeconds, Number(options.maxDurationSeconds) || 5)
  const fallbackAngles = parseAnglesInput(fallback?.angles || ['Medium shot'])
  const parsedAngles = parseAnglesInput(shot?.angles)
  // Preserve free-text fields exactly while editing. Prompt builders trim at queue time.
  const fallbackBeat = firstDefinedTextValue(
    getOwnTextFieldValue(fallback, 'videoBeat'),
    getOwnTextFieldValue(fallback, 'imageBeat'),
    getOwnTextFieldValue(fallback, 'beat')
  )
  const imageBeat = firstDefinedTextValue(
    getOwnTextFieldValue(shot, 'imageBeat'),
    getOwnTextFieldValue(shot, 'beat'),
    getOwnTextFieldValue(fallback, 'imageBeat'),
    getOwnTextFieldValue(fallback, 'beat')
  )
  const videoBeat = firstDefinedTextValue(
    getOwnTextFieldValue(shot, 'videoBeat'),
    getOwnTextFieldValue(shot, 'beat'),
    getOwnTextFieldValue(fallback, 'videoBeat'),
    fallbackBeat
  )
  const shotType = String(shot?.shotType || fallback?.shotType || '').trim()
  const cameraDirection = firstDefinedTextValue(
    getOwnTextFieldValue(shot, 'cameraDirection'),
    getOwnTextFieldValue(fallback, 'cameraDirection')
  )
  const duration = clampNumberValue(
    shot?.durationSeconds,
    minDurationSeconds,
    maxDurationSeconds,
    clampNumberValue(fallback?.durationSeconds, minDurationSeconds, maxDurationSeconds, 3)
  )
  const takes = clampNumberValue(
    shot?.takesPerAngle,
    1,
    4,
    clampNumberValue(fallback?.takesPerAngle, 1, 4, 1)
  )

  return {
    // Preserve unknown keys first (music-video payload like musicShotType,
    // audioStart, length, shotPrompt, referenceImagePrompt lives here).
    // Known keys below override so the normalizer stays authoritative for
    // pipeline-critical fields.
    ...(shot && typeof shot === 'object' ? shot : {}),
    id: `${sceneId}_SH${shotIndex + 1}`,
    index: shotIndex + 1,
    beat: videoBeat, // Legacy alias retained for old persisted plans.
    imageBeat,
    videoBeat,
    shotType,
    cameraDirection,
    durationSeconds: Number(duration.toFixed(2)),
    takesPerAngle: Math.round(takes),
    angles: parsedAngles.length > 0 ? parsedAngles : (fallbackAngles.length > 0 ? fallbackAngles : ['Medium shot']),
    cameraPresetId: String(shot?.cameraPresetId || fallback?.cameraPresetId || 'auto'),
  }
}

function resolveCameraPresetAngles(presetId, targetCount = 2) {
  const preset = YOLO_CAMERA_PRESET_OPTIONS.find((option) => option.id === presetId)
  const preferred = Array.isArray(preset?.angles) ? preset.angles : []
  const fallbackPool = ['Medium shot', 'Wide shot', 'Close-up', 'Eye level', 'Low angle', 'High angle', 'POV', 'Tracking shot']
  const count = Math.max(1, Math.min(8, Number(targetCount) || preferred.length || 1))
  return Array.from({ length: count }, (_, index) => preferred[index] || fallbackPool[index % fallbackPool.length])
}

function normalizePersistedYoloPlan(rawPlan = []) {
  if (!Array.isArray(rawPlan)) return []
  return rawPlan.map((scene, sceneIndex) => {
    const sceneId = String(scene?.id || `S${sceneIndex + 1}`)
    const shots = Array.isArray(scene?.shots) ? scene.shots : []
    return {
      ...scene,
      id: sceneId,
      index: Number(scene?.index) || (sceneIndex + 1),
      shots: shots.map((shot, shotIndex) => normalizeShotForScene(sceneId, shot, shotIndex, shot)),
    }
  })
}

/**
 * Compose the motion/video prompt that gets written into the LTX 2.3
 * audio-conditioned workflow (node 1624). Built from the script's Motion
 * prompt + shot-type suffix + concept/style continuity lines + an optional
 * lyric cue for vocal-aligned shots (so the encoder has the line the singer
 * is mouthing without making b-roll look like lip-sync coverage).
 */
function composeMusicShotVideoPrompt({
  motionPromptRaw = '',
  shotTypeOption = null,
  lyricMoment = '',
  concept = '',
  styleNotes = '',
  cameraDirection = '',
}) {
  const shouldUseLyricCue = Boolean(shotTypeOption?.needsVocalAlignment)
  const lyricCue = shouldUseLyricCue ? String(lyricMoment || '')
    .replace(/["'\u2018\u2019\u201C\u201D]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240) : ''
  const motion = String(motionPromptRaw || '').trim()
  const conceptLine = String(concept || '').trim()
  // Music-audio vocabulary never reaches generation prompts (issue #91):
  // "rap, 90 BPM, male vocal" in a motion prompt invents rapper/DJ visuals
  // in b-roll. The director-LLM brief still receives the raw field.
  const styleLine = extractVisualStyleNotes(styleNotes)
  const cameraLine = String(cameraDirection || '').trim()
  const shotSuffix = String(shotTypeOption?.promptSuffix || '').trim()

  const parts = [
    motion,
    cameraLine ? `Camera: ${cameraLine}.` : '',
    shotSuffix,
    lyricCue ? `The artist visibly sings this exact lyric phrase: "${lyricCue}".` : '',
    conceptLine ? `Concept: ${conceptLine}.` : '',
    styleLine ? `Style: ${styleLine}.` : '',
  ].filter(Boolean)
  return parts.join(' ')
}

function buildMusicVideoNegativePrompt(baseNegativePrompt = '', shotType = '') {
  return String(baseNegativePrompt || '').trim()
}

/**
 * Compose the reference-image prompt used by the storyboard pass to generate
 * the per-shot keyframe still. Built from the script's Keyframe prompt plus
 * shot-type-specific framing cues (close / wide / b-roll).
 *
 * This is the prompt the stills workflow (nano-banana-2 / Qwen image edit)
 * renders against; the artist reference image (if set) anchors identity.
 */
function composeMusicShotReferencePrompt({
  keyframePromptRaw = '',
  shotTypeOption = null,
  concept = '',
  styleNotes = '',
  cameraDirection = '',
}) {
  const keyframe = String(keyframePromptRaw || '').trim()
  const conceptLine = String(concept || '').trim()
  // Same guard as the motion composer: only VISUAL style survives into the
  // still-image prompt (issue #91).
  const styleLine = extractVisualStyleNotes(styleNotes)
  const cameraLine = String(cameraDirection || '').trim()
  const shotFocus = shotTypeOption?.id === 'b_roll'
    ? 'Environment-focused cinematic cutaway.'
    : shotTypeOption?.id === 'performance_wide'
      ? 'Artist visible in a wider framing, natural body posture, readable expression.'
      : 'Artist visible with a readable face, natural performance posture.'
  const continuityFocus = shotTypeOption?.id === 'b_roll'
    ? 'Use cohesive environment, lighting, art direction, and key props.'
    : 'Maintain consistent subject identity and wardrobe across the video.'
  const renderRule = shotTypeOption?.id === 'b_roll'
    ? 'Create one full-frame cinematic still with one uninterrupted camera view.'
    : 'Render one cinematic keyframe still, no collage, no split screen, no multiple panels.'

  const parts = [
    keyframe,
    cameraLine ? `${shotTypeOption?.id === 'b_roll' ? 'Viewpoint' : 'Camera setup'}: ${cameraLine}.` : '',
    shotFocus,
    conceptLine ? `Concept: ${conceptLine}.` : '',
    styleLine ? `Style: ${styleLine}.` : '',
    renderRule,
    continuityFocus,
  ].filter(Boolean)
  return parts.join(' ')
}

function buildPromptOnlyBrollFallbackPrompt(variant = {}) {
  const sourcePrompt = String(
    variant?.keyframePrompt
      || variant?.storyboardPrompt
      || variant?.prompt
      || ''
  ).trim()
  const exclusionPattern = /\b(?:collage|split[- ]screen|multiple panels?|diptych|triptych|storyboard grid|comic panels?|before\/after|montage|performer singing|on-screen text|captions?|subtitles?|labels?|watermarks?|random letters?|fake typography|overlay words?|end-card words?|adjacent shots?)\b/i
  const cleanedPrompt = sourcePrompt
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => part.trim())
    .filter((part) => part && !exclusionPattern.test(part))
    .join(' ')
    .replace(/^Single cinematic keyframe still for\s+\S+\s+\S+\.\s*/i, '')
    .replace(/^Use this full keyframe prompt:\s*/i, '')
    .replace(/\bCamera setup:\s*/gi, 'Viewpoint: ')
    .trim()
  const framing = String(variant?.angle || '').trim()

  return [
    cleanedPrompt,
    framing ? `${framing} composition.` : '',
    'Full-frame cinematic photograph with one uninterrupted camera view, cohesive lighting, natural depth, and a clearly defined focal point.',
  ].filter(Boolean).join(' ')
}

/**
 * Build a music-video plan from a director-format script (ad-style grammar
 * extended with `Lyric moment:`, `Length:`, `Artist:`, and `Start at:`).
 *
 * audioStart resolution (Phase 8 — SRT-first):
 *   1. Performance lip-sync shots with a timed `Lyric moment:` use SRT/LRC
 *      timing, even if the LLM also wrote a conflicting `Start at:`.
 *   2. `Start at:` on the shot — parsed via parseTimeSpecToSeconds.
 *   3. `Lyric moment:` fuzzy-matched against the parsed SRT/LRC (if the
 *      single `lyrics` field happens to be in a timed format).
 *   4. `Lyric moment:` fuzzy-matched against plain lyrics + linear estimate
 *      (path when the `lyrics` field is plain text).
 *   5. Cumulative sum of prior shot lengths (the old behavior).
 *
 * The chosen path is recorded on the shot as `audioStartSource` so the
 * inspector / validation layer can surface it and coverage checks can tell
 * pinned vs. inferred placements apart.
 *
 * Input shape:
 *   { script, lyrics, concept, styleNotes, targetDuration,
 *     songDurationSeconds, cast }
 *
 * The `lyrics` field is a single blob that the planner auto-detects as
 * plain text, SRT, or LRC via detectTimedLyricsFormat. When timed, tiers 2
 * (SRT fuzzy) + validation cross-check run; when plain, tier 3 (legacy
 * linear estimate) + [Name] tag resolution run. There is no separate SRT
 * input — the Option A merge in Phase 8 collapsed the two.
 *
 * Output:
 *   { scenes, warnings } — scenes matches flattenYoloPlanVariants' expected
 *   shape; warnings is a flat list of { kind, message, ... } entries.
 */
function buildMusicVideoPlanFromScript(options = {}) {
  const {
    script = '',
    lyrics = '',
    concept = '',
    styleNotes = '',
    targetDuration = 30,
    songDurationSeconds = 0,
    cast = [],
    places = [],
  } = options

  // Warnings accumulator lives at the top of the function so every tier —
  // lyric parsing, artist resolution, and the tail-end coverage/overlap/
  // drift checks — can push into it without order dependency.
  const warnings = []

  const parsed = parseStructuredDirectorScript(script, {
    // Music plan flattens each parsed shot to 1 angle × 1 take. The shared
    // pipeline requires takesPerAngle, so we hardcode 1 here to match the
    // yoloActive*PerScene overrides in music mode.
    takesPerAngle: 1,
    targetDurationSeconds: targetDuration,
    variationSeed: 0,
    styleNotes: '',
    minShotDurationSeconds: MUSIC_VIDEO_SHOT_DEFAULTS.minShotLengthSeconds,
    maxShotDurationSeconds: MUSIC_VIDEO_SHOT_DEFAULTS.maxShotLengthSeconds,
  })
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { scenes: [], warnings }
  }

  // Detect format on the single lyrics blob. 'srt' / 'lrc' route into the
  // timed path; 'unknown' / 'empty' route into the plain-lyrics path.
  const lyricsFormat = detectTimedLyricsFormat(lyrics)
  const lyricsIsTimed = lyricsFormat === 'srt' || lyricsFormat === 'lrc'

  // Timed-lyric parse (only when the format actually looks timed — otherwise
  // parseTimedLyrics returns no lines and we skip the tier-2 fuzzy path).
  const parsedTimed = lyricsIsTimed ? parseTimedLyrics(lyrics) : { lines: [], error: null }
  const timedLyricLines = Array.isArray(parsedTimed.lines) ? parsedTimed.lines : []
  const hasTimedLyrics = timedLyricLines.length > 0
  if (parsedTimed.error) {
    warnings.push({
      shotIndex: 0,
      shotLabel: '',
      kind: 'srt-parse-error',
      raw: lyricsFormat,
      message: `Lyrics Timing: ${parsedTimed.error}`,
    })
  }

  // Plain-lyrics parse: only meaningful when the paste isn't a timed file.
  // When the blob is SRT/LRC, skipping this saves us a weird secondary tag
  // parse against something shaped wrong.
  const taggedLyricLines = lyricsIsTimed ? [] : parseLyricsWithTags(lyrics)
  const lyricLineTexts = taggedLyricLines.map((entry) => entry.text)
  const lyricLinesLegacy = lyricsIsTimed ? [] : parseLyricLines(lyrics)
  // Prefer the tagged parse's line list when we got a tag structure out, but
  // fall back to the legacy cleaner if the user wrote plain lyrics with no
  // brackets at all (behaves identically in that case).
  const effectiveLyricLines = lyricLineTexts.length > 0 ? lyricLineTexts : lyricLinesLegacy

  const safeCast = Array.isArray(cast) ? cast.filter((c) => c?.assetId) : []
  const defaultCastMember = safeCast[0] || null
  const safeTargetDuration = Math.max(10, Number(targetDuration) || 30)
  const safeSongDuration = Math.max(0, Number(songDurationSeconds) || 0)
  const result = []
  const coverageRanges = [] // [{ start, end, shotIndex, label, source }]
  let runningAudioStart = 0
  // The sung lines a shot already starts on (by start time), for shots that share a line.
  const lyricLineStartsUsed = new Set()
  let flatShotIndex = 0

  for (const scene of parsed) {
    for (const scriptShot of scene?.shots || []) {
      flatShotIndex += 1

      const shotTypeId = resolveMusicVideoShotTypeFromText(scriptShot.shotType) || 'performance'
      const shotTypeOption = getMusicVideoShotTypeOption(shotTypeId)
      const { length: clampedLength } = clampMusicVideoShotLength(scriptShot.durationSeconds)
      const coverageType = String(scriptShot.coverageType || scene?.coverageType || '').trim()
      const coverageLabel = String(scriptShot.coverageLabel || scene?.coverageLabel || '').trim()
      const coverageKey = coverageLabel || coverageType || 'primary'

      const lyricMomentHint = String(scriptShot.lyricMoment || '').trim()
      const startAtRaw = String(scriptShot.startAtRaw || '').trim()
      const isVocalAlignedShot = Boolean(shotTypeOption?.needsVocalAlignment)
      const isEnvironmentOrDetailCoverage = coverageType === 'environmental_broll' || coverageType === 'detail_broll'
      const effectiveLyricMomentHint = isVocalAlignedShot ? lyricMomentHint : ''
      if (lyricMomentHint && !isVocalAlignedShot) {
        warnings.push({
          shotIndex: flatShotIndex,
          shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
          kind: 'broll-lyric-moment-ignored',
          raw: lyricMomentHint,
          message: `Shot ${flatShotIndex}${scriptShot.label ? ` (${scriptShot.label})` : ''}: Lyric moment was ignored because b-roll/cutaway shots must not lip-sync.`,
          severity: 'info',
        })
      }

      // Tier 1 — explicit `Start at:` from the script (Phase 8).
      const explicitStart = startAtRaw ? parseTimeSpecToSeconds(startAtRaw) : null
      if (startAtRaw && explicitStart === null) {
        warnings.push({
          shotIndex: flatShotIndex,
          shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
          kind: 'unparseable-start-at',
          raw: startAtRaw,
          message: `Shot ${flatShotIndex}${scriptShot.label ? ` (${scriptShot.label})` : ''}: "Start at: ${startAtRaw}" is not a recognizable time (expected e.g. 0:15, 15s, or 00:00:15,500).`,
        })
      }

      // Tier 2 — fuzzy-match the Lyric moment against parsed SRT/LRC.
      const timedMatch = effectiveLyricMomentHint && hasTimedLyrics
        // A repeated line is matched to the repeat nearest the script's own time.
        ? findTimedLyricLineByText(effectiveLyricMomentHint, timedLyricLines, { nearSeconds: explicitStart })
        : null

      // Tier 3 — legacy linear estimate based on plain lyric line index.
      const lineIdx = effectiveLyricMomentHint && effectiveLyricLines.length > 0
        ? findLyricLineIndex(effectiveLyricMomentHint, effectiveLyricLines)
        : -1

      let audioStart
      let audioStartSource
      const hasTimedMatch = timedMatch && typeof timedMatch.startSec === 'number'
      // Two shots written for ONE sung line: the first starts where the line
      // starts; the second keeps the script's own, later time, which falls
      // inside the same line. Sending both to the line's start put them on the
      // same moment.
      const lineAlreadyStarted = hasTimedMatch && lyricLineStartsUsed.has(timedMatch.startSec)
      // One long, slowly sung line: a script time well inside it means "this
      // part of the line". Sending the shot to the line's first word put it on
      // top of the shots before it and left a hole where it belonged.
      const scriptMeansInsideLine = hasTimedMatch && scriptTimeBelongsInsideLine(explicitStart, timedMatch, timedLyricLines)
      if (isVocalAlignedShot && scriptMeansInsideLine) {
        lyricLineStartsUsed.add(timedMatch.startSec)
        audioStart = explicitStart
        audioStartSource = 'start-at-inside-line'
      } else if (isVocalAlignedShot && lineAlreadyStarted && explicitStart !== null && explicitStart > timedMatch.startSec) {
        audioStart = explicitStart
        audioStartSource = 'start-at-inside-line'
      } else if (isVocalAlignedShot && hasTimedMatch) {
        lyricLineStartsUsed.add(timedMatch.startSec)
        audioStart = timedMatch.startSec
        audioStartSource = 'srt-fuzzy'
        if (explicitStart !== null) {
          const drift = Math.abs(explicitStart - timedMatch.startSec)
          if (drift >= 0.5) {
            audioStartSource = 'srt-fuzzy-overrode-start-at'
            warnings.push({
              shotIndex: flatShotIndex,
              shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
              kind: 'performance-start-at-overridden',
              raw: startAtRaw,
              message: `Shot ${flatShotIndex}${scriptShot.label ? ` (${scriptShot.label})` : ''}: performance lip-sync uses SRT timing (${formatSecondsAsMMSS(timedMatch.startSec)}) instead of Start at (${formatSecondsAsMMSS(explicitStart)}) for "${lyricMomentHint}".`,
              severity: 'info',
            })
          }
        }
      } else if (explicitStart !== null) {
        audioStart = explicitStart
        audioStartSource = 'start-at'
      } else if (hasTimedMatch) {
        audioStart = timedMatch.startSec
        audioStartSource = 'srt-fuzzy'
      } else if (lineIdx >= 0) {
        audioStart = estimateLyricLineStartSeconds(lineIdx, effectiveLyricLines.length, safeTargetDuration)
        audioStartSource = 'lyric-linear'
      } else {
        audioStart = runningAudioStart
        audioStartSource = 'continue'
      }

      // Artist resolution priority:
      //   1. Per-shot `Artist:` override from the script
      //   2. The `[Name]` tag on the matched lyric line (if any)
      //   3. The first cast member ("default lead"), if a cast exists
      //   4. No reference (model improvises)
      //
      // We short-circuit as soon as a non-empty resolution is produced, so
      // an explicit `Artist: jane` wins even if the lyric tag says [Rose].
      let resolvedMembers = []
      let resolvedSource = ''
      const artistOverrideRaw = String(scriptShot.artistRaw || '').trim()
      if (artistOverrideRaw && isEnvironmentOrDetailCoverage) {
        warnings.push({
          shotIndex: flatShotIndex,
          shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
          kind: 'artist-ignored-for-non-character-broll',
          raw: artistOverrideRaw,
          message: `Shot ${flatShotIndex}${scriptShot.label ? ` (${scriptShot.label})` : ''}: Artist was ignored because environmental/detail b-roll should not attach a performer reference.`,
          severity: 'info',
        })
      } else if (artistOverrideRaw) {
        const names = splitCastNameList(artistOverrideRaw)
        const { members, unresolved } = resolveCastMembersFromNameList(names, safeCast)
        if (members.length > 0) {
          resolvedMembers = members
          resolvedSource = 'script-override'
        }
        for (const name of unresolved) {
          warnings.push({
            shotIndex: flatShotIndex,
            shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
            kind: 'unresolved-artist-override',
            raw: name,
            message: `Shot ${flatShotIndex}${scriptShot.label ? ` (${scriptShot.label})` : ''}: "Artist: ${name}" did not match any cast member.`,
          })
        }
      }
      if (resolvedMembers.length === 0 && !isEnvironmentOrDetailCoverage && lineIdx >= 0) {
        const tags = taggedLyricLines[lineIdx]?.tags || []
        if (tags.length > 0) {
          const { members, unresolved } = resolveCastMembersFromNameList(tags, safeCast)
          if (members.length > 0) {
            resolvedMembers = members
            resolvedSource = 'lyric-tag'
          }
          for (const name of unresolved) {
            warnings.push({
              shotIndex: flatShotIndex,
              shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
              kind: 'unresolved-lyric-tag',
              raw: name,
              message: `Shot ${flatShotIndex}: lyric tag "[${name}]" did not match any cast member.`,
            })
          }
        }
      }
      // People the picture's words name but the Artist line left out. A script
      // often names only the main person of a shot; the other one would then be
      // sent without a picture and come out as a stranger.
      if (!isEnvironmentOrDetailCoverage) {
        const alsoNamed = findCastNamedInText(scriptShot.keyframePromptRaw || scriptShot.imageBeat, safeCast)
          .filter((member) => !resolvedMembers.some((m) => m?.id === member?.id))
        if (alsoNamed.length > 0) {
          if (resolvedMembers.length === 0) resolvedSource = 'keyframe-words'
          resolvedMembers = [...resolvedMembers, ...alsoNamed]
          warnings.push({
            shotIndex: flatShotIndex,
            shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
            kind: 'artist-added-from-keyframe-words',
            raw: alsoNamed.map((m) => m?.label || m?.slug).join(', '),
            message: `Shot ${flatShotIndex}: the picture's words name ${alsoNamed.map((m) => m?.label || m?.slug).join(' and ')}, so their picture is sent too.`,
            severity: 'info',
          })
        }
      }
      if (resolvedMembers.length === 0 && isVocalAlignedShot && defaultCastMember) {
        resolvedMembers = [defaultCastMember]
        resolvedSource = 'default-cast'
      }
      // The queue code currently supports up to two reference-image slots
      // (referenceAssetId1 / referenceAssetId2). If the user specified three+
      // (e.g. Artist: all with a 4-piece band), we keep slots 1–2 and warn.
      if (resolvedMembers.length > 2) {
        const dropped = resolvedMembers.slice(2).map((m) => m?.label || m?.slug).filter(Boolean)
        warnings.push({
          shotIndex: flatShotIndex,
          shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
          kind: 'too-many-artists',
          raw: dropped.join(', '),
          message: `Shot ${flatShotIndex}: ${resolvedMembers.length} cast members resolved, but only two reference slots are available (${dropped.join(', ')} were dropped).`,
        })
      }
      // The shot's place, if the script names one. Its picture takes a slot the
      // people have left free; with two people on screen it rides on words only.
      const placeRaw = String(scriptShot.placeRaw || '').trim()
      const shotPlace = placeRaw ? findPlace(placeRaw, places) : null
      if (placeRaw && !shotPlace && Array.isArray(places) && places.length > 0) {
        warnings.push({
          shotIndex: flatShotIndex,
          shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
          kind: 'place-not-found',
          raw: placeRaw,
          message: `Shot ${flatShotIndex}: place "${placeRaw}" did not match any of your places.`,
        })
      }
      const picturesWithPlace = withPlacePicture(resolvedMembers.slice(0, 2).map((m) => m?.assetId), shotPlace?.assetId)
      if (shotPlace && !picturesWithPlace.placeUsed) {
        warnings.push({
          shotIndex: flatShotIndex,
          shotLabel: scriptShot.label || `Shot ${flatShotIndex}`,
          kind: 'place-picture-not-sent',
          raw: shotPlace.label,
          message: `Shot ${flatShotIndex}: two people are in this shot, so the picture of "${shotPlace.label}" is not sent. The place is described in words only.`,
          severity: 'info',
        })
      }
      const slot1 = picturesWithPlace.assetIds[0] || null
      const slot2 = picturesWithPlace.assetIds[1] || null

      const videoPrompt = composeMusicShotVideoPrompt({
        motionPromptRaw: scriptShot.motionPromptRaw || scriptShot.videoBeat,
        shotTypeOption,
        lyricMoment: effectiveLyricMomentHint,
        concept,
        styleNotes,
        cameraDirection: scriptShot.cameraDirection,
      })
      const referencePrompt = composeMusicShotReferencePrompt({
        keyframePromptRaw: scriptShot.keyframePromptRaw || scriptShot.imageBeat,
        shotTypeOption,
        concept,
        styleNotes,
        cameraDirection: scriptShot.cameraDirection,
      }) + (picturesWithPlace.placeUsed ? ` ${placeHint(shotPlace)}` : '')

      // Each script shot becomes its own scene with exactly one shot, because
      // the shared storyboard/video pipeline flattens scene → shot → angle
      // and music videos don't use the scene grouping beyond display labels.
      const sceneIdStr = `M${flatShotIndex}`
      const shotIdStr = `${sceneIdStr}_SH1`

      result.push({
        id: sceneIdStr,
        index: flatShotIndex,
        label: scriptShot.label || scene?.label || '',
        coverageType,
        coverageLabel,
        coverageSectionIndex: Number(scene?.coverageSectionIndex || scriptShot?.coverageSectionIndex) || null,
        coverageSectionLabel: String(scene?.coverageSectionLabel || scriptShot?.coverageSectionLabel || '').trim(),
        shots: [{
          id: shotIdStr,
          index: 1,
          // Legacy pipeline fields so flattenYoloPlanVariants + the shared
          // queue code consume this without branching on music vs ad.
          beat: videoPrompt,
          imageBeat: referencePrompt,
          videoBeat: videoPrompt,
          shotType: '',
          cameraDirection: String(scriptShot.cameraDirection || ''),
          durationSeconds: Number(clampedLength.toFixed(2)),
          takesPerAngle: 1,
          angles: ['Medium shot'],
          cameraPresetId: 'auto',
          // Music-video-specific payload consumed by modifyMusicVideoShotWorkflow.
          musicShotType: shotTypeId,
          coverageType,
          coverageLabel,
          coverageSectionIndex: Number(scriptShot?.coverageSectionIndex || scene?.coverageSectionIndex) || null,
          coverageSectionLabel: String(scriptShot?.coverageSectionLabel || scene?.coverageSectionLabel || '').trim(),
          audioStart: Number(Number(audioStart).toFixed(2)),
          length: Number(clampedLength.toFixed(2)),
          shotPrompt: videoPrompt,
          referenceImagePrompt: referencePrompt,
          // Resolved per-shot artist references. queueYoloStoryboardVariants
          // reads these (in music mode) to fill referenceAssetId1/2 before
          // falling back to the default single-artist field.
          resolvedArtistAssetIds: [slot1, slot2].filter(Boolean),
          resolvedArtistSource: resolvedSource,
          resolvedArtistLabels: resolvedMembers.slice(0, 2).map((m) => m?.label || m?.slug || ''),
          // The place this shot is filmed in. When its picture is sent it is
          // already among resolvedArtistAssetIds above.
          resolvedPlaceLabel: shotPlace?.label || '',
          resolvedPlaceAssetId: picturesWithPlace.placeUsed ? shotPlace.assetId : '',
          // Always the place's picture, even when two people fill both
          // slots: a person's own workflow can take it in its own input.
          shotPlaceAssetId: shotPlace?.assetId || '',
          scriptPlaceRaw: placeRaw,
          // Phase 8 timing diagnostics — surfaced in the shot inspector and
          // consumed by the validation/coverage passes below.
          audioStartSource,
          scriptStartAtRaw: startAtRaw,
          srtMatchedLineIndex: timedMatch ? timedMatch.index : -1,
          // Diagnostic / editable metadata so future UI can show the raw
          // script fields back to the user without reparsing.
          scriptShotLabel: scriptShot.label || '',
          scriptLyricMoment: lyricMomentHint,
          scriptLyricLineIndex: lineIdx,
          scriptArtistRaw: artistOverrideRaw,
        }],
      })

      coverageRanges.push({
        shotIndex: flatShotIndex,
        label: scriptShot.label || `Shot ${flatShotIndex}`,
        start: Number(audioStart),
        end: Number(audioStart) + clampedLength,
        source: audioStartSource,
        lyricMoment: lyricMomentHint,
        srtMatch: timedMatch || null,
        coverageKey,
        coverageType,
        coverageLabel,
      })

      // Advance the cumulative cursor from wherever this shot actually lands
      // so unhinted shots that follow will continue from here (not from some
      // stale previous value). This matters most for mixed scripts that
      // interleave pinned and continue-from-previous shots.
      runningAudioStart = Number(audioStart) + clampedLength
    }
  }

  // ============ Phase 8c — validation pass =============================
  //
  // All three checks push into the same `warnings` array with distinct
  // `kind` values so the UI can group or filter later. They're intentionally
  // non-fatal: a bad coverage ratio still lets the user click Build / Run,
  // because sometimes "leave gaps on purpose" (e.g. instrumental breaks) is
  // what the user wants.

  // 1) Coverage / gap summary — only meaningful once we know the song length.
  const coverageGroups = new Map()
  for (const range of coverageRanges) {
    const key = String(range.coverageKey || 'primary')
    if (!coverageGroups.has(key)) {
      coverageGroups.set(key, {
        key,
        label: String(range.coverageLabel || range.coverageType || '').trim(),
        ranges: [],
      })
    }
    coverageGroups.get(key).ranges.push(range)
  }

  if (safeSongDuration > 0 && coverageGroups.size > 1) {
    for (const group of coverageGroups.values()) {
      const gaps = computeCoverageGaps(
        group.ranges.map((r) => ({ start: r.start, end: r.end })),
        safeSongDuration,
        0.75
      )
      const coveredSeconds = group.ranges.reduce(
        (acc, r) => acc + Math.max(0, Math.min(r.end, safeSongDuration) - Math.max(0, r.start)),
        0
      )
      const coveragePct = Math.round((coveredSeconds / safeSongDuration) * 100)
      const labelPrefix = group.label ? `${group.label}: ` : ''
      warnings.push({
        shotIndex: 0,
        shotLabel: group.label,
        kind: 'coverage-summary',
        raw: '',
        message: `${labelPrefix}Plan covers ${formatSecondsAsMMSS(coveredSeconds)} of your ${formatSecondsAsMMSS(safeSongDuration)} song (${coveragePct}%).${
          gaps.length > 0
            ? ` Gaps: ${gaps.map((g) => `${formatSecondsAsMMSS(g.start)}-${formatSecondsAsMMSS(g.end)}`).join(', ')}.`
            : ' No gaps.'
        }`,
        severity: gaps.length === 0 ? 'info' : coveragePct >= 90 ? 'info' : 'warning',
        gaps,
        coveredSeconds,
        songDuration: safeSongDuration,
        coveragePct,
        coverageKey: group.key,
        coverageLabel: group.label,
      })
    }
  }

  if (safeSongDuration > 0 && coverageRanges.length > 0 && coverageGroups.size <= 1) {
    const gaps = computeCoverageGaps(
      coverageRanges.map((r) => ({ start: r.start, end: r.end })),
      safeSongDuration,
      0.75 // ignore gaps shorter than 0.75s — noise
    )
    const coveredSeconds = coverageRanges.reduce(
      (acc, r) => acc + Math.max(0, Math.min(r.end, safeSongDuration) - Math.max(0, r.start)),
      0
    )
    const coveragePct = Math.round((coveredSeconds / safeSongDuration) * 100)
    warnings.push({
      shotIndex: 0,
      shotLabel: '',
      kind: 'coverage-summary',
      raw: '',
      message: `Plan covers ${formatSecondsAsMMSS(coveredSeconds)} of your ${formatSecondsAsMMSS(safeSongDuration)} song (${coveragePct}%).${
        gaps.length > 0
          ? ` Gaps: ${gaps.map((g) => `${formatSecondsAsMMSS(g.start)}–${formatSecondsAsMMSS(g.end)}`).join(', ')}.`
          : ' No gaps.'
      }`,
      severity: gaps.length === 0 ? 'info' : coveragePct >= 90 ? 'info' : 'warning',
      gaps,
      coveredSeconds,
      songDuration: safeSongDuration,
      coveragePct,
    })
  }

  // 2) Lyric-moment cross-check — for each shot that has BOTH a Start at:
  //    and a Lyric moment that matched a timed line, we can compare them.
  //    Drift above 1s is suspicious; drift above 2.5s almost always means
  //    the LLM got the timing wrong.
  for (const range of coverageRanges) {
    if (range.source !== 'start-at') continue
    if (!range.lyricMoment || !range.srtMatch) continue
    const drift = Math.abs(range.start - range.srtMatch.startSec)
    if (drift >= 1.0) {
      warnings.push({
        shotIndex: range.shotIndex,
        shotLabel: range.label,
        kind: 'lyric-timing-drift',
        raw: '',
        message: `Shot ${range.shotIndex}: Start at (${formatSecondsAsMMSS(range.start)}) disagrees with SRT timing for "${range.lyricMoment}" (${formatSecondsAsMMSS(range.srtMatch.startSec)}) by ${drift.toFixed(1)}s.`,
        severity: drift >= 2.5 ? 'warning' : 'info',
      })
    }
  }

  // 3) Overlap detector — any two shots whose [start, end] intervals
  //    intersect. Adjacent ranges that only touch (a.end === b.start) are
  //    fine. We compare every pair so the warning list stays informative
  //    even when three+ shots stack up.
  for (const group of coverageGroups.values()) {
    const sortedRanges = [...group.ranges].sort((a, b) => a.start - b.start)
    for (let i = 0; i < sortedRanges.length - 1; i += 1) {
      const a = sortedRanges[i]
      const b = sortedRanges[i + 1]
      if (b.start < a.end - 0.01) {
        const overlap = Math.min(a.end, b.end) - b.start
        const labelPrefix = group.label ? `${group.label}: ` : ''
        warnings.push({
          shotIndex: b.shotIndex,
          shotLabel: b.label,
          kind: 'shot-overlap',
          raw: '',
          message: `${labelPrefix}Shot ${b.shotIndex} (${formatSecondsAsMMSS(b.start)}) overlaps Shot ${a.shotIndex} (ends ${formatSecondsAsMMSS(a.end)}) by ${overlap.toFixed(1)}s.`,
          severity: 'warning',
          coverageKey: group.key,
          coverageLabel: group.label,
        })
      }
    }
  }

  return { scenes: result, warnings }
}

/**
 * Short display badge for a pass type. Used on alt-script tabs so the user
 * can tell "alt performance" from "environmental b-roll" at a glance.
 */
function getMusicVideoPassBadge(passType) {
  switch (passType) {
    case 'alt_performance':     return 'ALT'
    case 'environmental_broll': return 'ENV'
    case 'detail_broll':        return 'DET'
    default:                    return '??'
  }
}

/**
 * Human-readable name for a pass type, used in tooltips and header labels.
 */
function getMusicVideoPassDisplayName(passType) {
  switch (passType) {
    case 'alt_performance':     return 'Alt Performance'
    case 'environmental_broll': return 'Environmental B-roll'
    case 'detail_broll':        return 'Detail B-roll'
    default:                    return 'Alt Pass'
  }
}

const MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE = 'music-video-easy-mode'
const AD_TIMELINE_ASSEMBLY_MODE = 'ad-easy-mode'

function getAdVideoVariantWorkflowKey(variantKey, workflowId) {
  const key = String(variantKey || '').trim()
  const workflow = String(workflowId || '').trim()
  return key && workflow ? `${key}::${workflow}` : ''
}

function getMusicVideoVariantWorkflowKey(variantKey, workflowId) {
  const key = String(variantKey || '').trim()
  const workflow = String(workflowId || '').trim()
  return key && workflow ? `${key}::${workflow}` : ''
}

function buildGeneratedEditTimelineName(prefix, detail = '') {
  const safePrefix = String(prefix || 'Generated Edit').replace(/\s+/g, ' ').trim()
  const safeDetail = String(detail || '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const name = safeDetail ? `${safePrefix} - ${safeDetail}` : safePrefix
  return name.slice(0, 80)
}

async function ensureGeneratedEditTimeline({ name, width, height, fps, color = null } = {}) {
  const projectState = useProjectStore.getState()
  if (!projectState.currentProject) {
    return { ok: false, message: 'Open or create a project before assembling an edit timeline.' }
  }

  const timelineName = buildGeneratedEditTimelineName(name || 'Generated Edit')
  const timelines = projectState.currentProject.timelines || []
  let timeline = timelines.find((candidate) => candidate?.name === timelineName) || null
  if (!timeline) {
    timeline = projectState.createTimeline({
      name: timelineName,
      width: Number(width) || null,
      height: Number(height) || null,
      fps: Number(fps) || null,
      color,
    })
  }
  if (!timeline?.id) {
    return { ok: false, message: `Could not create timeline "${timelineName}".` }
  }

  const freshProjectState = useProjectStore.getState()
  if (freshProjectState.currentTimelineId !== timeline.id) {
    const switched = await freshProjectState.switchTimeline(timeline.id)
    if (!switched) {
      return { ok: false, message: `Could not switch to timeline "${timelineName}".` }
    }
  }

  return { ok: true, timeline, timelineName }
}

function normalizeMusicVideoCoverageTrackKey(value = '') {
  const text = String(value || '').trim().toLowerCase()
  return text
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || 'main-sequence'
}

function getMusicVideoTimelineCoverageLabel(coverage = {}, fallback = '') {
  const explicitLabel = String(coverage?.label || '').trim()
  if (explicitLabel) return explicitLabel
  const type = String(coverage?.type || fallback || '').trim()
  switch (type) {
    case 'main_sequence': return 'Main sequence'
    case 'performance_pass': return 'Performance pass'
    case 'story_broll': return 'Story b-roll'
    case 'environmental_broll': return 'Environmental b-roll'
    case 'detail_broll': return 'Detail inserts'
    default:
      return String(fallback || type || 'Main sequence')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase())
  }
}

function getMusicVideoTimelineTrackName(coverage = {}, fallback = '') {
  return `MV - ${getMusicVideoTimelineCoverageLabel(coverage, fallback)}`
}

function hasMusicVideoCoverageSectionHeaders(script = '') {
  return /(?:^|\n)\s*(?:coverage|pass)\s+\d+\s*[:\-]/i.test(String(script || ''))
}

/**
 * Derive a sensible default label for a newly-created alt script slot.
 *
 * For alt_performance we fold in the user's variant descriptor so the tab
 * reads as "Alt: Volvo night" instead of generic "Alt Performance". For the
 * b-roll passes we number duplicates so "Env", "Env #2", "Env #3" can coexist
 * — useful when you want to experiment with different environmental angles.
 */
function deriveAltScriptLabel(passType, variantDescriptor, existingScripts) {
  const trimmedVariant = String(variantDescriptor || '').trim()

  if (passType === 'alt_performance') {
    if (trimmedVariant) {
      // Clip to a tab-friendly length, trimming on a word boundary when we can.
      const maxLen = 32
      let clipped = trimmedVariant.slice(0, maxLen)
      if (trimmedVariant.length > maxLen) {
        const lastSpace = clipped.lastIndexOf(' ')
        if (lastSpace > 12) clipped = clipped.slice(0, lastSpace)
        clipped = `${clipped.trim()}…`
      }
      return `Alt: ${clipped}`
    }
    return dedupeLabel('Alt Performance', existingScripts)
  }

  const base = passType === 'environmental_broll' ? 'Environmental' : 'Detail'
  return dedupeLabel(base, existingScripts)
}

function dedupeLabel(base, existingScripts) {
  const existing = Array.isArray(existingScripts) ? existingScripts : []
  const taken = new Set(existing.map((s) => String(s?.label || '').toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base
  for (let n = 2; n < 500; n += 1) {
    const candidate = `${base} #${n}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
  return `${base} #${Date.now()}`
}

function makeAltScriptId() {
  return `alt-script-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Supported music-video prompt "passes". A pass is a full script pointed at
 * the same song timeline but serving a different editorial purpose — think
 * of it like a second unit shoot. The master pass is the backbone; the alt
 * passes give you cutaway coverage that layers on top in the NLE.
 *
 *   - master:              performance-driven backbone script (the default)
 *   - alt_performance:     second performance of the song in a different
 *                          setting (car, rooftop, etc.) to intercut with
 *                          the master. Requires a variantDescriptor.
 *   - environmental_broll: no-performer b-roll of world/atmosphere, tiles
 *                          the master's timings for frame-accurate layering.
 *   - detail_broll:        macro/insert b-roll, subdivides longer master
 *                          beats into shorter textural shots.
 */
const MUSIC_VIDEO_PROMPT_PASSES = Object.freeze([
  'master',
  'alt_performance',
  'environmental_broll',
  'detail_broll',
])

function normalizeMusicVideoCoveragePlan(coveragePlan) {
  if (!coveragePlan || typeof coveragePlan !== 'object') return null
  const rawSections = Array.isArray(coveragePlan.sections) ? coveragePlan.sections : []
  const sections = rawSections
    .map((section, index) => {
      const type = String(section?.type || '').trim() || 'main_sequence'
      const label = String(section?.label || '').trim() || `Coverage ${index + 1}`
      const intent = String(section?.intent || '').trim()
      return { type, label, intent }
    })
    .filter((section) => section.label)
  if (sections.length <= 1) return null
  return {
    sections,
    performancePassCount: Math.max(0, Number(coveragePlan.performancePassCount) || 0),
    includeStoryBroll: Boolean(coveragePlan.includeStoryBroll),
    includeEnvironmentalBroll: Boolean(coveragePlan.includeEnvironmentalBroll),
    includeDetailBroll: Boolean(coveragePlan.includeDetailBroll),
  }
}

function buildMusicVideoCoveragePlanPrompt(coveragePlan) {
  const plan = normalizeMusicVideoCoveragePlan(coveragePlan)
  if (!plan) return ''
  const lines = [
    'Coverage plan:',
    'Return ONE combined script containing these coverage sections in this exact order. Do not return separate files.',
    'Each coverage section contains normal Shot blocks. Every shot still needs Start at, Shot type, Keyframe prompt, Motion prompt, Camera, and Length.',
    'Every non-performance-only coverage section must cover the full audio duration, not only the span containing lyrics. If the final lyric ends before the music ends, continue with outro/instrumental b-roll until the song ends.',
    'B-roll, environmental, and detail coverage must tile as adjacent video clips: each shot has a Start at, and its Length should end exactly at the next shot Start at. The final shot must end at the full audio duration.',
    'B-roll shot starts must NOT be constrained to lyric/SRT offsets. Use lyric timings only as emotional/story landmarks, then create continuous b-roll coverage between and beyond those lyric moments.',
    'Do not write one long take for any pass. Break every pass into 2-8 second clips aligned to the song timing.',
    'Use the exact Coverage type and Coverage label fields shown below so Velorn can group the shots later.',
  ]
  plan.sections.forEach((section, index) => {
    lines.push(`  Coverage ${index + 1}: ${section.label}`)
    lines.push(`    Coverage type: ${section.type}`)
    lines.push(`    Coverage label: ${section.label}`)
    if (section.intent) lines.push(`    Purpose: ${section.intent}`)
    if (section.type === 'performance_pass') {
      lines.push('    Shot rule: use only performance or performance_wide shots for lyric/vocal moments. Keep Artist and Lyric moment fields on every shot. Use exact SRT lyric starts. It is OK and expected for this pass to have gaps during instrumental or non-vocal sections.')
    } else if (section.type === 'story_broll') {
      lines.push('    Shot rule: use b_roll shots for a coherent start-middle-end story across the full song timeline; include Artist only for visible non-singing cast narrative moments, and omit Artist for places, objects, or atmosphere.')
    } else if (section.type === 'environmental_broll') {
      lines.push('    Shot rule: use b_roll shots only across the full song timeline. Show places, atmosphere, empty rooms, exterior locations, weather, signage, vehicles, landscapes, and environmental texture. Do not include Artist, visible performers, or lip-sync.')
    } else if (section.type === 'detail_broll') {
      lines.push('    Shot rule: use b_roll shots only across the full song timeline; focus on short macro/detail inserts, textures, props, instruments, hands, and atmosphere. Do not include Artist unless the shot is explicitly a story_broll cast moment.')
    } else {
      lines.push('    Shot rule: this is the primary sequence and may mix performance, performance_wide, and b_roll based on the song.')
    }
  })
  return lines.join('\n')
}

/**
 * Build a single clipboard-ready prompt the user can paste into an LLM
 * (Claude, GPT, Gemini, etc.) to produce a timing-correct director script
 * for the music-video mode.
 *
 * The prompt bundles together:
 *   - Role + goal statement (pass-specific)
 *   - Song + target duration context
 *   - Cast roster (with slugs the LLM should use in Artist: fields)
 *   - Concept / style notes
 *   - Full lyrics and, if available, an SRT/LRC with real timings
 *   - Pass-specific rules (on top of the universal format rules)
 *   - (Alt passes only) the current master script as a timing/lyric anchor
 *   - A strict format spec the LLM must return verbatim
 *
 * We keep every section labeled so the LLM can see which parts of its
 * output need to quote verbatim (the SRT, the master timings) versus
 * synthesize fresh (the shots).
 */
function buildMusicVideoLLMPrompt(options = {}) {
  const {
    songName = '',
    songDurationSeconds = 0,
    targetDuration = 30,
    concept = '',
    styleNotes = '',
    lyrics = '',
    cast = [],
    places = [],
    pass = 'master',
    variantDescriptor = '',
    masterScript = '',
    coveragePlan = null,
  } = options

  const effectivePass = MUSIC_VIDEO_PROMPT_PASSES.includes(pass) ? pass : 'master'
  const effectiveCoveragePlan = effectivePass === 'master'
    ? normalizeMusicVideoCoveragePlan(coveragePlan)
    : null

  // Detect whether the single lyrics blob is plain text or timed (SRT/LRC).
  // This flips the section label so the LLM knows whether the timings are
  // authoritative (quote verbatim into `Start at:`) or need to be estimated
  // evenly across the song.
  const lyricsFormat = detectTimedLyricsFormat(lyrics)
  const lyricsIsTimed = lyricsFormat === 'srt' || lyricsFormat === 'lrc'

  const sections = []

  // Pass-specific intro — tells the LLM which editorial job this script is
  // serving so it doesn't just rehash the master performance.
  const roleIntro = buildMusicVideoPassIntro(effectivePass, variantDescriptor)
  sections.push(roleIntro)
  sections.push('Return ONLY the script in the exact format shown at the bottom. Do not include commentary, headers, or explanations outside the script.')

  const songMeta = []
  if (songName) songMeta.push(`Song: ${songName}`)
  if (songDurationSeconds > 0) songMeta.push(`Song length: ${formatSecondsAsMMSS(songDurationSeconds)} (${songDurationSeconds.toFixed(1)}s)`)
  if (songDurationSeconds > 0) {
    songMeta.push(`Director script length: cover the full song through approximately ${formatSecondsAsMMSS(songDurationSeconds)} (${songDurationSeconds.toFixed(1)}s).`)
  } else {
    songMeta.push(`Target music-video length: ~${targetDuration}s (used because no song duration is available yet).`)
  }
  sections.push(songMeta.join('\n'))

  // B-roll-only passes don't need the cast roster — there are no performers
  // to reference. Keeping it out of the prompt avoids tempting the LLM to
  // slip in an Artist: line on a b_roll shot.
  const isBrollOnlyPass = effectivePass === 'environmental_broll' || effectivePass === 'detail_broll'
  if (!isBrollOnlyPass) {
    if (Array.isArray(cast) && cast.length > 0) {
      const castBlock = ['Cast — use these exact slugs in the Artist: field:']
      for (const c of cast) {
        const slug = c?.slug || ''
        const label = c?.label || slug || 'Artist'
        const roleLabel = getMusicVideoCastRoleLabel(c?.role)
        const role = roleLabel ? ` (${roleLabel})` : ''
        const notes = String(c?.notes || c?.voiceNotes || '').trim()
        castBlock.push(`  - ${slug}: ${label}${role}${notes ? ` — ${notes}` : ''}`)
      }
      castBlock.push('For duets, use "Artist: slug1, slug2". For the full cast, use "Artist: all".')
      sections.push(castBlock.join('\n'))
    } else {
      sections.push('Cast: (no cast defined — you may omit the Artist: field entirely, or use "Artist: artist" as a generic slot).')
    }
  }
  const placesBlock = placesBriefBlock(places)
  if (placesBlock) sections.push(placesBlock)

  if (concept.trim()) {
    sections.push(`Concept / story:\n${concept.trim()}`)
  }
  if (styleNotes.trim()) {
    sections.push(`Song style / visual look notes:\n${styleNotes.trim()}`)
  }

  if (lyricsIsTimed) {
    const formatLabel = lyricsFormat.toUpperCase()
    sections.push(`Lyrics (${formatLabel} — authoritative timings, quote these exact times for "Start at:"):\n${lyrics.trim()}`)
  } else if (lyrics.trim()) {
    sections.push(`Lyrics (plain text — no timings provided, estimate evenly across the song):\n${lyrics.trim()}`)
  } else {
    sections.push('Lyrics: (none provided — feel free to write an instrumental-style script; use "Shot type: b_roll" for every shot).')
  }

  // Universal format rules — these apply regardless of pass.
  const coveragePlanPrompt = effectiveCoveragePlan
    ? buildMusicVideoCoveragePlanPrompt(effectiveCoveragePlan)
    : ''
  if (coveragePlanPrompt) sections.push(coveragePlanPrompt)

  const fullTimelineDuration = Math.max(Number(songDurationSeconds) || 0, Number(targetDuration) || 0)
  const timelineRules = fullTimelineDuration > 0 ? [
    `  - The script timeline MUST cover the full audio duration through approximately ${formatSecondsAsMMSS(fullTimelineDuration)} (${fullTimelineDuration.toFixed(1)}s).`,
    '  - Lyrics/SRT lines are timing anchors for vocal moments only; the last lyric is NOT the end of the music video unless it also reaches the full audio duration.',
    '  - If the song continues after the final lyric, fill the outro/instrumental tail with b_roll or non-singing performance_wide shots. Omit Lyric moment during those sections.',
    '  - For b-roll/environment/detail coverage, treat each Start at as a clip boundary: Length must equal the time until the next shot starts, so clips butt together cleanly in the timeline with no manual moving.',
    '  - The final shot should end at, or slightly after, the full song duration. Do not stop the plan at the final lyric line.',
  ].join('\n') : ''
  if (timelineRules) sections.push(timelineRules)

  const rules = [
    'Rules:',
    '  0. The returned script must be self-contained. Put the story, setting, wardrobe, lighting, color, continuity, and camera language directly inside each shot block.',
    '  1. Every shot MUST include a "Start at:" field with a time like "0:15" or "15.5s". If you pasted SRT/LRC, use the exact start of the matching line.',
    '  2. Every shot MUST include "Length:" in seconds (between 2 and 8 — LTX 2.3 works best here).',
    '  3. Main sequence and b-roll/detail/environment sections MUST tile the full song/audio duration with no gaps, including intro, instrumental breaks, and any outro after the final lyric. Performance-only passes may leave gaps during instrumental or non-vocal sections.',
    '  3a. For b-roll/detail/environment sections, every shot Length MUST be calculated from the next shot boundary: current Length = next Start at - current Start at. For the final shot, Length = full song duration - final Start at. Avoid overlaps and avoid uncovered dark gaps.',
    '  4. "Shot type:" must be one of: performance, performance_wide, b_roll. Use performance/performance_wide when the singer\'s face is visible and lip-syncing; use b_roll for everything else.',
    '  4a. A b_roll shot may include Artist only as a visual/non-singing reference in story_broll or main_sequence coverage. If a band/performance cast member is singing or mouthing lyrics, the shot type MUST be performance or performance_wide, not b_roll.',
    '  4b. Environmental_broll and detail_broll shots MUST omit Artist. They should be places, props, textures, hands, silhouettes, or atmosphere, not assigned performer portraits.',
    '  5. For vocal lines, add "Lyric moment:" quoting the specific lyric line. For instrumentals or b_roll, omit Lyric moment.',
    '  6. Use "Artist:" to list every cast member who is visibly present in the shot, by slug, separated by commas (at most two, for example "Artist: rose, jake"). If two cast members are in the picture, name both: a person who is not named is drawn as a stranger. Omit when the shot is b_roll with no performer visible.',
    '  7. "Keyframe prompt:" describes the opening still and must include location, subject, wardrobe/props, lighting, color palette, composition, and the subject\'s readable emotional state when a person appears.',
    '  8. "Motion prompt:" describes what moves in the clip: lip-sync/performance action, character movement, camera movement, atmosphere, and any story action. Include camera motion and character blocking/emotion, not just a static description.',
    '  9. Keep wardrobe, location, and lighting consistent across adjacent shots unless the script deliberately calls for a hard cut.',
    '  10. Do NOT invent lyrics. If the song is instrumental at a given moment, omit Lyric moment for that shot.',
  ]
  sections.push(rules.join('\n'))

  // Pass-specific rules layer on top of the universal ones. For the master
  // pass this is a no-op; for alt passes it's where we constrain shot types,
  // inherit timings, and forbid copying the master's imagery.
  const passRules = buildMusicVideoPassRules(effectivePass, variantDescriptor)
  if (passRules) sections.push(passRules)

  // For alt passes, feed the current master script in so the LLM can anchor
  // timings + lyric moments without us having to re-emit the SRT separately.
  if (effectivePass !== 'master' && masterScript.trim()) {
    sections.push(`Master performance script (for timing and lyric reference ONLY — do NOT copy shots or imagery):\n${masterScript.trim()}`)
  }

  sections.push(buildMusicVideoPassFormatSpec(effectivePass, effectiveCoveragePlan))

  return sections.join('\n\n')
}

function getPlainMusicLyricLines(rawLyrics = '') {
  const format = detectTimedLyricsFormat(rawLyrics)
  if (format === 'srt' || format === 'lrc' || format === 'empty') return []
  const taggedLines = parseLyricsWithTags(rawLyrics)
    .map((entry) => String(entry?.text || '').trim())
    .filter(Boolean)
  const lines = taggedLines.length > 0 ? taggedLines : parseLyricLines(rawLyrics)
  return lines
    .map((line) => String(line || '').trim())
    .filter((line) => line && !line.startsWith('#'))
}

function interpolateCueBoundary(cues = [], position = 0) {
  if (!Array.isArray(cues) || cues.length === 0) return 0
  const sorted = cues
    .map((cue) => ({
      start: Number(cue?.start) || 0,
      end: Number(cue?.end) || 0,
    }))
    .filter((cue) => cue.end > cue.start)
    .sort((a, b) => a.start - b.start)
  if (sorted.length === 0) return 0

  const clamped = Math.max(0, Math.min(sorted.length, Number(position) || 0))
  const lower = Math.floor(clamped)
  const fraction = clamped - lower
  if (lower <= 0) {
    return sorted[0].start + (sorted[0].end - sorted[0].start) * fraction
  }
  if (lower >= sorted.length) return sorted[sorted.length - 1].end
  const prevEnd = sorted[lower - 1].end
  const nextStart = sorted[lower].start
  return prevEnd + (nextStart - prevEnd) * fraction
}

function tokenizeLyricsForTiming(value = '') {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1)
}

function levenshteinDistance(a = '', b = '') {
  const left = String(a || '')
  const right = String(b || '')
  if (left === right) return 0
  if (!left) return right.length
  if (!right) return left.length

  const prev = Array.from({ length: right.length + 1 }, (_, index) => index)
  const curr = Array(right.length + 1).fill(0)
  for (let i = 1; i <= left.length; i += 1) {
    curr[0] = i
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      )
    }
    for (let j = 0; j <= right.length; j += 1) prev[j] = curr[j]
  }
  return prev[right.length]
}

function tokenSimilarity(a = '', b = '') {
  const left = String(a || '')
  const right = String(b || '')
  if (!left || !right) return 0
  if (left === right) return 1
  const maxLen = Math.max(left.length, right.length)
  if (maxLen <= 2) return left === right ? 1 : 0
  return 1 - (levenshteinDistance(left, right) / maxLen)
}

function tokensMatchForTiming(lyricToken = '', asrToken = '') {
  const left = String(lyricToken || '')
  const right = String(asrToken || '')
  if (!left || !right) return false
  if (left === right) return true
  if (left.length <= 2 || right.length <= 2) return false
  return tokenSimilarity(left, right) >= 0.78
}
function scoreCueTextMatch(lyricText = '', cueTexts = []) {
  const lyricTokens = tokenizeLyricsForTiming(lyricText)
  if (lyricTokens.length === 0) return 0
  const cueTokenSet = new Set(tokenizeLyricsForTiming(cueTexts.join(' ')))
  if (cueTokenSet.size === 0) return 0
  let hits = 0
  for (const token of lyricTokens) {
    if (cueTokenSet.has(token)) hits += 1
  }
  return hits / lyricTokens.length
}

function findBestCueSpanForLyric(line = '', cues = [], cursor = 0, expectedPosition = 0, expectedSpan = 1) {
  const cueCount = Array.isArray(cues) ? cues.length : 0
  if (cueCount === 0) return null
  const spanHint = Math.max(1, Math.round(expectedSpan) || 1)
  const minStart = Math.max(cursor, Math.floor(expectedPosition) - 2)
  const maxStart = Math.min(cueCount - 1, Math.ceil(expectedPosition) + 4)
  let best = null
  for (let start = minStart; start <= maxStart; start += 1) {
    const minSpan = Math.max(1, spanHint - 1)
    const maxSpan = Math.max(minSpan, spanHint + 2)
    for (let span = minSpan; span <= maxSpan; span += 1) {
      const end = Math.min(cueCount - 1, start + span - 1)
      const cueTexts = cues.slice(start, end + 1).map((cue) => cue?.text || '')
      const score = scoreCueTextMatch(line, cueTexts)
      if (!best || score > best.score) {
        best = { startIndex: start, endIndex: end, score }
      }
    }
  }
  return best && best.score >= 0.25 ? best : null
}

function normalizeAsrWordsForLyricTiming(asrWords = []) {
  return (Array.isArray(asrWords) ? asrWords : [])
    .map((word, index) => {
      const text = String(word?.text || '').trim()
      const tokens = tokenizeLyricsForTiming(text)
      const start = Number(word?.start)
      const end = Number(word?.end)
      if (!text || tokens.length === 0 || !Number.isFinite(start) || !Number.isFinite(end)) return null
      return {
        index,
        text,
        tokens,
        start,
        end: end > start ? end : start + 0.08,
      }
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start)
}

function median(values = []) {
  const nums = values
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b)
  if (nums.length === 0) return null
  const mid = Math.floor(nums.length / 2)
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2
}

function estimatePrefixStartFromLookbehind(words = [], firstWordIndex = 0, lyricTokens = [], firstTokenIndex = 0, typicalWordDuration = 0.45, cursor = 0) {
  const firstWord = words[firstWordIndex]
  if (!firstWord || firstTokenIndex <= 0) return firstWord?.start ?? 0

  const skippedLyricTokens = lyricTokens.slice(0, firstTokenIndex)
  const prefixDuration = Math.max(0.7, skippedLyricTokens.length * Math.max(0.65, typicalWordDuration))
  const baselineStart = Math.max(0, firstWord.start - prefixDuration)
  const joinedSkippedLyrics = skippedLyricTokens.join('')
  const lookbehindStart = Math.max(cursor, firstWordIndex - Math.max(5, skippedLyricTokens.length + 3))
  let best = null

  for (let i = lookbehindStart; i < firstWordIndex; i += 1) {
    const word = words[i]
    if (!word) continue
    const gap = firstWord.start - word.end
    if (gap < -0.05 || gap > 1.6) continue

    const duration = Math.max(0, word.end - word.start)
    const tokenSimilarityScore = Math.max(
      0,
      ...word.tokens.flatMap((asrToken) => (
        skippedLyricTokens.map((lyricToken) => tokenSimilarity(lyricToken, asrToken))
      )),
      ...word.tokens.map((asrToken) => tokenSimilarity(joinedSkippedLyrics, asrToken))
    )
    const durationScore = duration >= 0.18
      ? Math.min(1, duration / Math.max(0.5, prefixDuration))
      : 0
    const proximityScore = Math.max(0, 1 - (gap / 1.6))
    const indexDistancePenalty = (firstWordIndex - i - 1) * 0.05
    const score = tokenSimilarityScore * 0.55 + durationScore * 0.3 + proximityScore * 0.15 - indexDistancePenalty

    if (!best || score > best.score) {
      best = { word, duration, gap, tokenSimilarityScore, score }
    }
  }

  if (!best || best.score < 0.4) return baselineStart

  // Sung or hummed lead-ins are often collapsed into one long, wrong ASR token.
  // Use the tail of that token for the missing lyric prefix instead of pulling
  // the cue all the way back to the start of the vocalisation.
  const fromPreviousTail = Math.max(best.word.start, best.word.end - prefixDuration)
  if (best.tokenSimilarityScore >= 0.45 || best.duration >= 1.25) {
    return Math.min(baselineStart, fromPreviousTail)
  }

  return baselineStart
}

function findBestWordSpanForLyric(line = '', asrWords = [], cursor = 0) {
  const lyricTokens = tokenizeLyricsForTiming(line)
  const words = normalizeAsrWordsForLyricTiming(asrWords)
  if (lyricTokens.length === 0 || words.length === 0) return null

  const startLimit = Math.min(words.length, Math.max(0, cursor) + 80)
  let best = null

  for (let skip = 0; skip <= Math.min(3, lyricTokens.length - 1); skip += 1) {
    for (let startWordIndex = Math.max(0, cursor); startWordIndex < startLimit; startWordIndex += 1) {
      let wordIndex = startWordIndex
      const matches = []

      for (let tokenIndex = skip; tokenIndex < lyricTokens.length; tokenIndex += 1) {
        let foundIndex = -1
        const searchLimit = Math.min(words.length, wordIndex + 28)
        for (let i = wordIndex; i < searchLimit; i += 1) {
          if (words[i].tokens.some((asrToken) => tokensMatchForTiming(lyricTokens[tokenIndex], asrToken))) {
            foundIndex = i
            break
          }
        }
        if (foundIndex < 0) continue
        matches.push({ tokenIndex, wordIndex: foundIndex })
        wordIndex = foundIndex + 1
      }

      if (matches.length === 0) continue
      const first = matches[0]
      const last = matches[matches.length - 1]
      const matchedRatio = matches.length / lyricTokens.length
      const spanWordCount = Math.max(1, last.wordIndex - first.wordIndex + 1)
      const density = matches.length / spanWordCount
      const skippedPrefixPenalty = first.tokenIndex * 0.08
      const distancePenalty = Math.max(0, first.wordIndex - cursor) * 0.003
      const score = matchedRatio * 0.75 + density * 0.25 - skippedPrefixPenalty - distancePenalty

      if (!best || score > best.score) {
        best = { score, first, last, matches, words, lyricTokens }
      }
    }
  }

  if (!best || best.score < 0.38 || (best.matches.length < 2 && best.lyricTokens.length > 2)) return null

  const firstWord = best.words[best.first.wordIndex]
  const lastWord = best.words[best.last.wordIndex]
  const matchedDurations = best.matches
    .map(({ wordIndex }) => best.words[wordIndex].end - best.words[wordIndex].start)
    .map((duration) => Math.min(0.75, Math.max(0.18, duration)))
  const typicalWordDuration = median(matchedDurations) || 0.45
  const missingPrefixTokens = best.first.tokenIndex
  const missingSuffixTokens = Math.max(0, best.lyricTokens.length - best.last.tokenIndex - 1)

  let start = firstWord.start
  if (missingPrefixTokens > 0) {
    start = estimatePrefixStartFromLookbehind(
      best.words,
      best.first.wordIndex,
      best.lyricTokens,
      best.first.tokenIndex,
      typicalWordDuration,
      cursor
    )
  }

  let end = lastWord.end
  if (missingSuffixTokens > 0) {
    end += missingSuffixTokens * typicalWordDuration
  }
  if (end <= start) end = start + 0.4

  return {
    startIndex: best.first.wordIndex,
    endIndex: best.last.wordIndex,
    start,
    end,
    score: best.score,
  }
}

function buildSrtFromProvidedLyricsAndAsrTiming(rawLyrics = '', asrCues = [], asrWords = []) {
  const lyricLines = getPlainMusicLyricLines(rawLyrics)
  const normalizedWords = normalizeAsrWordsForLyricTiming(asrWords)
  if (lyricLines.length > 0 && normalizedWords.length > 0) {
    let wordCursor = 0
    const timedCues = lyricLines.map((line, index) => {
      const matchedSpan = findBestWordSpanForLyric(line, normalizedWords, wordCursor)
      if (matchedSpan) {
        wordCursor = Math.min(normalizedWords.length, matchedSpan.endIndex + 1)
        return {
          id: `lyrics-timing-${index + 1}`,
          start: matchedSpan.start,
          end: matchedSpan.end,
          text: line,
          words: [],
        }
      }
      const fallbackStart = wordCursor < normalizedWords.length ? normalizedWords[wordCursor].start : 0
      return {
        id: `lyrics-timing-${index + 1}`,
        start: fallbackStart,
        end: fallbackStart + 1.5,
        text: line,
        words: [],
      }
    })

    return {
      srt: formatCaptionCuesAsSrt(timedCues),
      cues: timedCues,
      firstStart: timedCues.length > 0 ? timedCues[0].start : null,
      lyricLineCount: lyricLines.length,
      cueCount: normalizedWords.length,
      timingSource: 'asr-word-alignment',
    }
  }

  const sortedCues = (Array.isArray(asrCues) ? asrCues : [])
    .map((cue) => ({
      ...cue,
      start: Number(cue?.start) || 0,
      end: Number(cue?.end) || 0,
      text: String(cue?.text || '').trim(),
    }))
    .filter((cue) => cue.end > cue.start)
    .sort((a, b) => a.start - b.start)
  const cueCount = sortedCues.length
  if (lyricLines.length === 0 || cueCount === 0) {
    return { srt: '', lyricLineCount: lyricLines.length, cueCount }
  }

  const wordWeights = lyricLines.map((line) => Math.max(1, line.split(/\s+/).filter(Boolean).length))
  const totalWeight = wordWeights.reduce((sum, weight) => sum + weight, 0) || lyricLines.length
  let cumulativeWeight = 0
  let cueCursor = 0
  const timedCues = lyricLines.map((line, index) => {
    const startPosition = (cumulativeWeight / totalWeight) * cueCount
    cumulativeWeight += wordWeights[index]
    const endPosition = (cumulativeWeight / totalWeight) * cueCount
    const matchedSpan = findBestCueSpanForLyric(line, sortedCues, cueCursor, startPosition, endPosition - startPosition)
    const start = matchedSpan
      ? sortedCues[matchedSpan.startIndex].start
      : interpolateCueBoundary(sortedCues, startPosition)
    const endRaw = matchedSpan
      ? sortedCues[matchedSpan.endIndex].end
      : interpolateCueBoundary(sortedCues, endPosition)
    const end = endRaw > start ? endRaw : start + 0.4
    if (matchedSpan) cueCursor = Math.min(cueCount, matchedSpan.endIndex + 1)
    return {
      id: `lyrics-timing-${index + 1}`,
      start,
      end,
      text: line,
      words: [],
    }
  })

  return {
    srt: formatCaptionCuesAsSrt(timedCues),
    cues: timedCues,
    firstStart: timedCues.length > 0 ? timedCues[0].start : null,
    lyricLineCount: lyricLines.length,
    cueCount,
    timingSource: 'asr-cue-alignment',
  }
}

function buildMusicVideoPassIntro(pass, variantDescriptor) {
  switch (pass) {
    case 'alt_performance': {
      const variant = String(variantDescriptor || '').trim()
      const variantLine = variant
        ? `Alt performance variant: ${variant}`
        : 'Alt performance variant: (unspecified — pick a distinct setting/wardrobe/lighting from the master that will cut against it cleanly)'
      return [
        'You are a music video director. I need you to write an ALT PERFORMANCE PASS for the song below.',
        'This is a SECOND lip-sync performance coverage pass for the vocal sections of the song, designed to intercut with the master performance pass (included at the bottom). Think of it as a separate second-unit shoot — different setting, different camera grammar — but same cast lip-syncing the same lyrics.',
        variantLine,
      ].join('\n')
    }
    case 'environmental_broll':
      return [
        'You are a music video director. I need you to write an ENVIRONMENTAL B-ROLL PASS for the song below.',
        'This pass is coverage of PLACES and ATMOSPHERE with NO performers in frame. It will layer alongside the master performance pass (included at the bottom) so the editor can cut to the world whenever the song needs breathing room.',
      ].join('\n')
    case 'detail_broll':
      return [
        'You are a music video director. I need you to write a DETAIL / INSERT B-ROLL PASS for the song below.',
        'This pass is TIGHT, MACRO, TEXTURAL inserts — gear, objects, hands, small story details. It will layer alongside the master performance pass (included at the bottom) so the editor can punch in rhythm and hide cuts.',
      ].join('\n')
    case 'master':
    default:
      return 'You are a music video director. I need you to write a shot-by-shot director script for the song below.'
  }
}

function getMusicVideoCastRoleLabel(roleId = '') {
  const role = MUSIC_VIDEO_CAST_ROLE_OPTIONS.find((option) => option.id === String(roleId || '').trim())
  return role?.label || String(roleId || '').trim()
}

function buildMusicVideoPassRules(pass, variantDescriptor) {
  switch (pass) {
    case 'alt_performance': {
      const variant = String(variantDescriptor || '').trim()
      const variantLine = variant
        ? `  - Every shot MUST be filmed in this variant setting: "${variant}". Do NOT reuse the master script's location, wardrobe, or lighting.`
        : '  - Pick ONE distinct setting/wardrobe/lighting different from the master and use it for every shot in this pass.'
      return [
        'Alt Performance Pass rules (on top of the universal rules above):',
        variantLine,
        '  - Shot type MUST be performance or performance_wide. Do NOT generate any b_roll shots in this pass.',
        '  - Keep Artist: and Lyric moment: fields on every shot — this is still a lip-sync pass.',
        '  - Start at: should follow the vocal/lyric timings. Generate your own shot rhythm appropriate to the variant setting. It is OK for this pass to have gaps during instrumental or non-vocal sections.',
        '  - Do NOT repeat the master script\'s Keyframe prompt or Motion prompt text. Invent fresh imagery that belongs to the variant setting.',
      ].join('\n')
    }
    case 'environmental_broll':
      return [
        'Environmental B-roll Pass rules (on top of the universal rules above):',
        '  - Every shot MUST use Shot type: b_roll.',
        '  - Do NOT include Artist: or Lyric moment: fields on any shot — omit them entirely.',
        '  - Do NOT show any performer\'s face or body in frame. The cast is absent from this pass.',
        '  - Build a clear environmental story with start, middle, and end. Reuse the same locations, symbols, and public pressure as the main/story b-roll idea instead of inventing unrelated places.',
        '  - Every environmental shot should reveal a story consequence: buildup, escalation, threat, aftermath, escape route, public reaction, or final quiet.',
        '  - Do NOT reuse only the master performance shot timings. Create a continuous b-roll shot grid from 0:00 to the full song end, filling every instrumental, intro, outro, and non-vocal gap.',
        '  - Each environmental shot must run until the next environmental shot starts. Calculate Length from the next Start at; the last shot runs until the full song end. This pass should drop into the timeline without moving clips.',
        '  - Use the master script and SRT only as landmarks for where the emotional/story energy changes. B-roll Start at values may fall between lyric offsets and should not require Lyric moment.',
        '  - Favor medium-to-wide framings. Shot lengths should skew 4–7s. Let shots breathe.',
        '  - INVENT NEW IMAGERY. Do NOT copy the master script\'s Keyframe prompt or Motion prompt text.',
      ].join('\n')
    case 'detail_broll':
      return [
        'Detail B-roll Pass rules (on top of the universal rules above):',
        '  - Every shot MUST use Shot type: b_roll.',
        '  - Do NOT include Artist: or Lyric moment: fields on any shot — omit them entirely.',
        '  - You MAY show hands, fingers, feet, backs of heads, silhouettes, or isolated body parts — but NEVER a recognizable face and NEVER a visible lip-sync.',
        '  - Build a clear detail story with start, middle, and end using recurring symbols/props/materials from the same b-roll narrative. Details should feel like evidence from the larger story, not random inserts.',
        '  - Every detail shot should reveal a story clue, emotional pressure point, transformation, damage, warning, decision, or aftermath.',
        '  - You do NOT need to match the master script\'s shot boundaries or lyric offsets. It is ENCOURAGED to subdivide the full song timeline into multiple shorter detail shots.',
        '  - Each detail shot must run until the next detail shot starts. Calculate Length from the next Start at; the last shot runs until the full song end. This pass should drop into the timeline without moving clips.',
        '  - Shot lengths should skew SHORTER: 2–4s is ideal, occasionally up to 5s.',
        '  - Still cover the full song with no gaps at all.',
        '  - INVENT NEW IMAGERY. Do NOT copy the master script\'s Keyframe prompt or Motion prompt text.',
      ].join('\n')
    case 'master':
    default:
      return ''
  }
}

function buildMusicVideoPassFormatSpec(pass, coveragePlan = null) {
  const isBrollOnly = pass === 'environmental_broll' || pass === 'detail_broll'
  const plan = normalizeMusicVideoCoveragePlan(coveragePlan)
  const coverageHeader = plan ? [
    'Coverage 1: Main scripted sequence',
    'Coverage type: main_sequence',
    'Coverage label: Main scripted sequence',
    '',
  ] : []
  if (isBrollOnly) {
    const label = pass === 'environmental_broll' ? 'Environmental establishing' : 'Detail insert'
    const keyframeA = pass === 'environmental_broll'
      ? 'Rain-slick alley at night, sodium streetlamp haloing the wet pavement, no people in frame, deep atmospheric haze.'
      : 'Macro insert on fingers pressing a fret, amber stage glow catching the string, shallow depth, heavy grain.'
    const motionA = pass === 'environmental_broll'
      ? 'Slow drift along the alley, puddles rippling, neon reflection shimmering on the ground.'
      : 'Fingers shift to the next fret, string vibrates, micro camera drift.'
    const keyframeB = pass === 'environmental_broll'
      ? 'Empty highway under overcast sky, pine forest on both shoulders, a single reflector post catching the light.'
      : 'Macro on a cassette tape spinning inside a car deck, dash backlight glowing green across the label.'
    const motionB = pass === 'environmental_broll'
      ? 'Locked-off static, wind pushes a ripple through a puddle in the foreground.'
      : 'Reels turn, dust drifts through the backlight, tape tension flickers.'
    return [
      'Required output format (verbatim — one block per shot):',
      '',
      ...coverageHeader,
      'Scene 1: Opening',
      '',
      `Shot 1: ${label}`,
      'Start at: 0:00',
      'Shot type: b_roll',
      `Keyframe prompt: ${keyframeA}`,
      `Motion prompt: ${motionA}`,
      'Camera: Slow drift, 35mm lens.',
      'Length: 4.5',
      '',
      'Shot 2: Cutaway',
      'Start at: 0:04.5',
      'Shot type: b_roll',
      `Keyframe prompt: ${keyframeB}`,
      `Motion prompt: ${motionB}`,
      'Camera: Locked-off, 85mm macro.',
      'Length: 3.2',
      '',
      '(...continue until the song is covered.)',
    ].join('\n')
  }

  return [
    'Required output format (verbatim — one block per shot):',
    '',
    ...coverageHeader,
    'Scene 1: Opening',
    '',
    'Shot 1: Wide establishing',
    'Start at: 0:00',
    'Lyric moment: "You paint your eyelids with correction fluid moons"',
    'Shot type: performance_wide',
    'Artist: rose',
    'Keyframe prompt: Singer leans against a neon-lit phone booth, rain-slick street behind her, warm sodium-lamp glow.',
    'Motion prompt: Slow push-in on the singer as she mouths the opening line, rain falling around her, headlights flaring in the distance.',
    'Camera: Slow dolly forward, eye level, 35mm lens.',
    'Length: 4.5',
    '',
    'Shot 2: Close-up',
    'Start at: 0:04.5',
    'Lyric moment: "Chewed up saints on the floor"',
    'Shot type: performance',
    'Artist: rose',
    'Keyframe prompt: Tight close-up on the singer\'s eyes, mascara starting to run.',
    'Motion prompt: Hold on her face as she sings, slight tilt down to catch a tear.',
    'Camera: Handheld, 85mm, shallow depth of field.',
    'Length: 3.2',
    '',
    '(...continue until the song is covered.)',
  ].join('\n')
}

// ============================================
// CinematographyTags Sub-component
// ============================================
function CinematographyTags({ onAddTag, selectedTags, onRemoveTag }) {
  const [activeCategory, setActiveCategory] = useState('Shot')
  const tabsRef = useRef(null)
  const scrollTabs = (dir) => tabsRef.current?.scrollBy({ left: dir * 100, behavior: 'smooth' })

  return (
    <div className="space-y-2">
      <div className="relative flex items-center">
        <button onClick={() => scrollTabs(-1)} className="absolute left-0 z-10 p-0.5 bg-sf-dark-900/90 hover:bg-sf-dark-700 rounded text-sf-text-muted"><ChevronLeft className="w-3 h-3" /></button>
        <div ref={tabsRef} className="flex gap-1 overflow-x-auto mx-5 pb-1" style={{ scrollbarWidth: 'none' }}>
          {CATEGORY_ORDER.map(cat => (
            <button key={cat} onClick={() => setActiveCategory(cat)}
              className={`px-2 py-1 rounded text-[10px] font-medium whitespace-nowrap transition-colors ${activeCategory === cat ? 'bg-sf-accent text-white' : 'bg-sf-dark-700 text-sf-text-muted hover:bg-sf-dark-600'}`}
            >{cat}</button>
          ))}
        </div>
        <button onClick={() => scrollTabs(1)} className="absolute right-0 z-10 p-0.5 bg-sf-dark-900/90 hover:bg-sf-dark-700 rounded text-sf-text-muted"><ChevronRight className="w-3 h-3" /></button>
      </div>
      <div className="bg-sf-dark-800/50 rounded-lg p-2">
        <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
          {SHOT_CATEGORIES[activeCategory].map(tag => {
            const sel = selectedTags.includes(tag)
            return (
              <button key={tag} onClick={() => sel ? onRemoveTag(tag) : onAddTag(tag)}
                className={`px-2 py-0.5 rounded text-[10px] transition-colors ${sel ? 'bg-sf-accent text-white' : 'bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary'}`}
              >{sel ? '+ ' : ''}{tag}</button>
            )
          })}
        </div>
      </div>
      {selectedTags.length > 0 && (
        <div className="flex items-center gap-1 flex-wrap">
          {selectedTags.map(tag => (
            <span key={tag} onClick={() => onRemoveTag(tag)} className="px-1.5 py-0.5 bg-sf-accent/20 text-sf-accent rounded text-[9px] cursor-pointer hover:bg-sf-accent/30">{tag} x</span>
          ))}
          <button onClick={() => selectedTags.forEach(onRemoveTag)} className="text-[9px] text-sf-text-muted hover:text-sf-error ml-1">Clear</button>
        </div>
      )}
    </div>
  )
}

// ============================================
// Asset Input Browser (left column)
// ============================================
function AssetInputBrowser({
  selectedAsset,
  onSelectAsset,
  filterType,
  frameTime,
  onFrameTimeChange,
  assetSlots = [],
  activeSlotId = 'asset',
  onActiveSlotChange = null,
  selectedAssetFields = {},
  onSelectAssetField = null,
}) {
  const { t } = useI18n()
  const { assets, folders } = useAssetsStore()
  const [search, setSearch] = useState('')
  const [currentFolderId, setCurrentFolderId] = useState(null)
  const videoRef = useRef(null)
  const canvasRef = useRef(null)

  const normalizedSearch = search.trim().toLowerCase()
  const activeSlot = assetSlots.find((slot) => slot.id === activeSlotId) || assetSlots[0] || {
    id: 'asset',
    label: 'Input asset',
    assetType: filterType,
    isPrimary: true,
  }
  const selectedAssetForActiveSlot = activeSlot.isPrimary
    ? selectedAsset
    : (selectedAssetFields?.[activeSlot.id] || null)

  const handleSelectAssetForActiveSlot = useCallback((asset) => {
    if (activeSlot.isPrimary || activeSlot.id === 'asset') {
      onSelectAsset(asset)
      return
    }
    onSelectAssetField?.(activeSlot.id, asset)
  }, [activeSlot.id, activeSlot.isPrimary, onSelectAsset, onSelectAssetField])

  const isCompatibleAsset = useCallback((asset) => {
    if (!asset || asset.type === 'mask') return false
    if (activeSlot && !activeSlot.isPrimary && activeSlot.assetType) return asset.type === activeSlot.assetType
    if (filterType === 'image') return asset.type === 'image' || asset.type === 'video'
    if (filterType === 'video') return asset.type === 'video'
    if (filterType === 'audio') return asset.type === 'audio'
    return true
  }, [activeSlot, filterType])

  const compatibleAssets = useMemo(
    () => assets.filter(isCompatibleAsset),
    [assets, isCompatibleAsset]
  )

  const folderById = useMemo(() => {
    const map = new Map()
    ;(folders || []).forEach((folder) => {
      if (folder?.id) map.set(folder.id, folder)
    })
    return map
  }, [folders])

  const foldersByParent = useMemo(() => {
    const map = new Map()
    ;(folders || []).forEach((folder) => {
      const parentId = folder?.parentId || null
      const next = map.get(parentId) || []
      next.push(folder)
      map.set(parentId, next)
    })
    for (const list of map.values()) {
      list.sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || '')))
    }
    return map
  }, [folders])

  const getFolderPath = useCallback((folderId = currentFolderId) => {
    const path = []
    let cursor = folderId
    const visited = new Set()
    while (cursor && !visited.has(cursor)) {
      visited.add(cursor)
      const folder = folderById.get(cursor)
      if (!folder) break
      path.unshift(folder)
      cursor = folder.parentId || null
    }
    return path
  }, [currentFolderId, folderById])

  const getDescendantFolderIds = useCallback((folderId) => {
    const ids = []
    const walk = (parentId) => {
      const children = foldersByParent.get(parentId) || []
      for (const child of children) {
        if (!child?.id) continue
        ids.push(child.id)
        walk(child.id)
      }
    }
    walk(folderId || null)
    return ids
  }, [foldersByParent])

  const getFolderAssetCount = useCallback((folderId) => {
    const folderIds = new Set([folderId || null, ...getDescendantFolderIds(folderId)])
    return compatibleAssets.filter((asset) => folderIds.has(asset.folderId || null)).length
  }, [compatibleAssets, getDescendantFolderIds])

  useEffect(() => {
    if (currentFolderId && !folderById.has(currentFolderId)) {
      setCurrentFolderId(null)
    }
  }, [currentFolderId, folderById])

  const currentSubfolders = useMemo(
    () => normalizedSearch ? [] : (foldersByParent.get(currentFolderId || null) || []),
    [currentFolderId, foldersByParent, normalizedSearch]
  )

  const visibleAssets = useMemo(() => {
    if (normalizedSearch) {
      return compatibleAssets.filter((asset) => {
        const nameMatches = String(asset.name || '').toLowerCase().includes(normalizedSearch)
        const pathMatches = getFolderPath(asset.folderId || null)
          .some((folder) => String(folder.name || '').toLowerCase().includes(normalizedSearch))
        return nameMatches || pathMatches
      })
    }
    return compatibleAssets.filter((asset) => (asset.folderId || null) === (currentFolderId || null))
  }, [compatibleAssets, currentFolderId, getFolderPath, normalizedSearch])

  const assetTypeLabel = filterType === 'image'
    ? 'image/video'
    : filterType || 'media'

  // When video loads, seek to frameTime
  useEffect(() => {
    if (videoRef.current && selectedAssetForActiveSlot?.type === 'video') {
      videoRef.current.currentTime = frameTime || 0
    }
  }, [frameTime, selectedAssetForActiveSlot])

  const handleVideoSeeked = () => {
    // Draw current frame to canvas for preview
    if (videoRef.current && canvasRef.current) {
      const v = videoRef.current
      const c = canvasRef.current
      c.width = v.videoWidth
      c.height = v.videoHeight
      c.getContext('2d').drawImage(v, 0, 0)
    }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex-shrink-0 p-2 border-b border-sf-dark-700">
        <div className="text-[10px] text-sf-text-muted uppercase tracking-wider mb-2">{t('generate.assets.inputSource')}</div>
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-sf-text-muted" />
          <input
            type="text" value={search} onChange={e => setSearch(e.target.value)}
            placeholder={t('generate.assets.search')}
            className="w-full pl-7 pr-2 py-1 bg-sf-dark-800 border border-sf-dark-600 rounded text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
          />
        </div>
        <div className="mt-2 flex items-center gap-1 overflow-x-auto text-[10px]">
          <button
            type="button"
            onClick={() => setCurrentFolderId(null)}
            className={`flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors ${
              !currentFolderId && !normalizedSearch ? 'bg-sf-accent/15 text-sf-accent' : 'text-sf-text-muted hover:bg-sf-dark-700 hover:text-sf-text-primary'
            }`}
          >
            <FolderOpen className="h-3 w-3" />
            {t('generate.assets.assets')}
          </button>
          {getFolderPath().map((folder) => (
            <div key={folder.id} className="flex items-center gap-1">
              <ChevronRight className="h-3 w-3 flex-shrink-0 text-sf-text-muted" />
              <button
                type="button"
                onClick={() => setCurrentFolderId(folder.id)}
                className={`max-w-[120px] truncate rounded px-1.5 py-0.5 transition-colors ${
                  folder.id === currentFolderId && !normalizedSearch ? 'bg-sf-accent/15 text-sf-accent' : 'text-sf-text-muted hover:bg-sf-dark-700 hover:text-sf-text-primary'
                }`}
              >
                {folder.name}
              </button>
            </div>
          ))}
        </div>
        {normalizedSearch && (
          <div className="mt-1 text-[9px] text-sf-text-muted">
            {t('generate.assets.searchingAll')}
          </div>
        )}
        {assetSlots.length > 0 && (
          <div className="mt-2 space-y-1">
            <div className="text-[9px] uppercase tracking-wider text-sf-text-muted">
              {t('generate.assets.assignTo')}
            </div>
            <div className="grid grid-cols-1 gap-1">
              {assetSlots.map((slot) => {
                const slotAsset = slot.isPrimary ? selectedAsset : selectedAssetFields?.[slot.id]
                const isActive = activeSlot.id === slot.id
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => onActiveSlotChange?.(slot.id)}
                    className={`rounded border px-2 py-1 text-left transition-colors ${
                      isActive
                        ? 'border-sf-accent bg-sf-accent/15 text-sf-accent'
                        : 'border-sf-dark-700 bg-sf-dark-800/70 text-sf-text-muted hover:border-sf-dark-500 hover:text-sf-text-primary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[10px] font-medium">{slot.label}</span>
                      <span className="shrink-0 text-[8px] uppercase opacity-70">{slot.assetType || 'media'}</span>
                    </div>
                    <div className={`mt-0.5 truncate text-[9px] ${slotAsset ? 'text-sf-text-secondary' : 'text-sf-text-muted'}`}>
                      {slotAsset?.name || t('generate.assets.nothingSelected')}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Selected asset preview + frame grabber */}
      {selectedAssetForActiveSlot && (
        <div className="flex-shrink-0 border-b border-sf-dark-700 p-2">
          <div className="text-[10px] text-sf-text-muted mb-1">
            {activeSlot.label}: <span className="text-sf-text-primary">{selectedAssetForActiveSlot.name}</span>
          </div>
          {activeSlot.isPrimary && selectedAssetForActiveSlot.type === 'video' && filterType === 'image' ? (
            (() => {
              const durationSec = selectedAssetForActiveSlot.duration ?? selectedAssetForActiveSlot.settings?.duration ?? 5
              const fps = selectedAssetForActiveSlot.fps ?? selectedAssetForActiveSlot.settings?.fps ?? 24
              const totalFrames = Math.max(0, Math.floor(durationSec * fps))
              const currentFrame = Math.min(totalFrames, Math.round((frameTime || 0) * fps))
              return (
                <div className="space-y-2">
                  <div className="relative aspect-video bg-sf-dark-800 rounded overflow-hidden">
                    <video
                      ref={videoRef}
                      src={selectedAssetForActiveSlot.url}
                      className="w-full h-full object-contain"
                      muted
                      onSeeked={handleVideoSeeked}
                      onLoadedMetadata={() => { if (videoRef.current) videoRef.current.currentTime = frameTime || 0 }}
                    />
                    <canvas ref={canvasRef} className="hidden" />
                    <div className="absolute bottom-1 right-1 px-1.5 py-0.5 bg-black/70 rounded text-[9px] text-white">
                      Frame {currentFrame}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] text-sf-text-muted w-6">0</span>
                    <input
                      type="range" min="0" max={durationSec} step={1 / Math.max(1, fps)}
                      value={frameTime || 0} onChange={e => onFrameTimeChange(parseFloat(e.target.value))}
                      className="flex-1 h-1 accent-sf-accent"
                    />
                    <span className="text-[9px] text-sf-text-muted w-8 text-right">{totalFrames}</span>
                  </div>
                  <div className="text-[9px] text-sf-text-muted">Drag slider to pick a frame from this video</div>
                </div>
              )
            })()
          ) : (
            <div className="aspect-video bg-sf-dark-800 rounded overflow-hidden">
              {selectedAssetForActiveSlot.type === 'video' ? (
                <video src={selectedAssetForActiveSlot.url} className="w-full h-full object-contain" muted />
              ) : selectedAssetForActiveSlot.type === 'image' ? (
                <img src={selectedAssetForActiveSlot.url} className="w-full h-full object-contain" alt={selectedAssetForActiveSlot.name} />
              ) : (
                <div className="w-full h-full flex items-center justify-center"><Music className="w-8 h-8 text-sf-text-muted" /></div>
              )}
            </div>
          )}
          <button onClick={() => handleSelectAssetForActiveSlot(null)} className="mt-1 text-[9px] text-sf-text-muted hover:text-sf-error">Clear selection</button>
        </div>
      )}

      {/* Folder-aware asset grid */}
      <div className="flex-1 overflow-auto p-2">
        {currentFolderId && !normalizedSearch && (
          <button
            type="button"
            onClick={() => setCurrentFolderId(folderById.get(currentFolderId)?.parentId || null)}
            className="mb-2 flex w-full items-center gap-2 rounded border border-sf-dark-700 bg-sf-dark-800/70 px-2 py-1.5 text-left text-[10px] text-sf-text-secondary transition-colors hover:border-sf-dark-500 hover:text-sf-text-primary"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Up one folder
          </button>
        )}

        {currentSubfolders.length > 0 && (
          <div className="mb-3 space-y-1">
            {currentSubfolders.map((folder) => {
              const count = getFolderAssetCount(folder.id)
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setCurrentFolderId(folder.id)}
                  className="flex w-full items-center gap-2 rounded border border-sf-dark-700 bg-sf-dark-800/70 px-2 py-1.5 text-left transition-colors hover:border-sf-dark-500 hover:bg-sf-dark-800"
                >
                  <FolderOpen className="h-4 w-4 flex-shrink-0 text-sf-accent" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-medium text-sf-text-primary">{folder.name}</div>
                    <div className="text-[9px] text-sf-text-muted">
                      {count} matching {count === 1 ? 'asset' : 'assets'}
                    </div>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 text-sf-text-muted" />
                </button>
              )
            })}
          </div>
        )}

        {visibleAssets.length === 0 && currentSubfolders.length === 0 ? (
          <div className="text-center py-8 text-sf-text-muted">
            <FolderOpen className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-xs">
              {normalizedSearch ? t('generate.assets.noMatches') : t('generate.assets.noneHere', { type: assetTypeLabel })}
            </p>
            <p className="text-[10px]">
              {normalizedSearch ? t('generate.assets.tryDifferent') : t('generate.assets.importHelp')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {visibleAssets.map(asset => {
              const isSelected = selectedAssetForActiveSlot?.id === asset.id
              const folderPath = getFolderPath(asset.folderId || null)
              return (
                <button key={asset.id} onClick={() => handleSelectAssetForActiveSlot(asset)}
                  className={`bg-sf-dark-800 border rounded overflow-hidden text-left transition-all ${isSelected ? 'border-sf-accent ring-1 ring-sf-accent' : 'border-sf-dark-600 hover:border-sf-dark-500'}`}
                >
                  <div className="aspect-video bg-sf-dark-700 flex items-center justify-center relative overflow-hidden">
                    {asset.type === 'video' && asset.url ? (
                      <video src={asset.url} className="w-full h-full object-cover" muted preload="metadata" />
                    ) : asset.type === 'image' && asset.url ? (
                      <img src={asset.url} className="w-full h-full object-cover" alt="" />
                    ) : (
                      <Music className="w-4 h-4 text-sf-text-muted" />
                    )}
                    <div className={`absolute top-0.5 left-0.5 px-1 py-0.5 rounded text-[7px] text-white ${asset.type === 'video' ? 'bg-blue-600/80' : asset.type === 'image' ? 'bg-green-600/80' : 'bg-purple-600/80'}`}>
                      {asset.type === 'video' ? 'VID' : asset.type === 'image' ? 'IMG' : 'AUD'}
                    </div>
                  </div>
                  <div className="px-1 py-0.5">
                    <p className="text-[9px] text-sf-text-primary truncate">{asset.name}</p>
                    {normalizedSearch && folderPath.length > 0 && (
                      <p className="text-[8px] text-sf-text-muted truncate">
                        {folderPath.map((folder) => folder.name).join(' / ')}
                      </p>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

// ============================================
// Helper: Extract frame from video as File
// ============================================
async function extractFrameAsFile(videoUrl, time, filename = 'frame.png') {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.crossOrigin = 'anonymous'
    video.muted = true
    video.preload = 'auto'
    video.src = videoUrl

    video.onloadedmetadata = () => {
      video.currentTime = Math.min(time, video.duration - 0.01)
    }

    video.onseeked = () => {
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      canvas.getContext('2d').drawImage(video, 0, 0)
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(new File([blob], filename, { type: 'image/png' }))
        } else {
          reject(new Error('Failed to extract frame'))
        }
      }, 'image/png')
    }

    video.onerror = () => reject(new Error('Failed to load video for frame extraction'))
  })
}

const GENERATE_WORKSPACE_LEGACY_STORAGE_KEY = 'generate-workspace-state'
const GENERATE_WORKSPACE_PROJECT_STORAGE_PREFIX = 'generate-workspace-state:project:'

function migrateGenerateWorkspaceState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const migrated = { ...value }
  if (migrated.workflowId === 'nano-banana-pro') {
    migrated.workflowId = 'nano-banana-2'
  }
  if (migrated.workflowId === 'ltx2-t2v' || migrated.workflowId === 'ltx2-i2v') {
    migrated.workflowId = 'wan22-i2v'
  }
  if (migrated.yoloVideoWorkflowTarget === 'ltx2-i2v' || migrated.yoloVideoWorkflowTarget === 'both') {
    migrated.yoloVideoWorkflowTarget = 'wan22-i2v'
  }
  return migrated
}

function getGenerateWorkspaceProjectScope(projectHandle, project) {
  if (typeof projectHandle === 'string' && projectHandle.trim()) {
    return `path:${projectHandle.trim()}`
  }
  if (project?.created) return `created:${project.created}`
  if (project?.name) return `name:${project.name}`
  return ''
}

function getGenerateWorkspaceProjectStorageKey(projectScope) {
  return projectScope ? `${GENERATE_WORKSPACE_PROJECT_STORAGE_PREFIX}${projectScope}` : ''
}

function getProjectAssetIdSet(project) {
  return new Set((Array.isArray(project?.assets) ? project.assets : [])
    .map((asset) => String(asset?.id || '').trim())
    .filter(Boolean))
}

function collectGenerateWorkspaceAssetIds(state) {
  const ids = [
    state?.selectedAssetId,
    state?.selectedAudioAssetId,
    state?.referenceAssetId1,
    state?.referenceAssetId2,
    state?.yoloAdProductAssetId,
    state?.yoloAdModelAssetId,
    state?.yoloAdVoiceoverAssetId,
    state?.yoloMusicAudioAssetId,
    state?.yoloMusicArtistAssetId,
  ]
  Object.values(state?.selectedAssetFieldIds || {}).forEach((assetId) => ids.push(assetId))
  ;(Array.isArray(state?.yoloMusicCast) ? state.yoloMusicCast : []).forEach((entry) => ids.push(entry?.assetId))
  ;(Array.isArray(state?.yoloMusicPlaces) ? state.yoloMusicPlaces : []).forEach((entry) => ids.push(entry?.assetId))
  return ids.map((id) => String(id || '').trim()).filter(Boolean)
}

function legacyGenerateStateMatchesProject(state, project) {
  const assetIds = collectGenerateWorkspaceAssetIds(state)
  if (assetIds.length === 0) return false
  const projectAssetIds = getProjectAssetIdSet(project)
  if (projectAssetIds.size === 0) return false
  return assetIds.every((assetId) => projectAssetIds.has(assetId))
}

function readGenerateWorkspaceStorage(storageKey) {
  if (!storageKey || typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(storageKey)
    return raw ? migrateGenerateWorkspaceState(JSON.parse(raw)) : null
  } catch (error) {
    console.error('Failed to load persisted Generate workspace state:', error)
    return null
  }
}

function loadPersistedGenerateWorkspaceState(project, projectHandle) {
  if (project && Object.prototype.hasOwnProperty.call(project, 'generateWorkspace')) {
    return migrateGenerateWorkspaceState(project.generateWorkspace)
  }

  const projectStorageKey = getGenerateWorkspaceProjectStorageKey(
    getGenerateWorkspaceProjectScope(projectHandle, project)
  )
  const projectState = readGenerateWorkspaceStorage(projectStorageKey)
  if (projectState) return projectState

  const legacyState = readGenerateWorkspaceStorage(GENERATE_WORKSPACE_LEGACY_STORAGE_KEY)
  return legacyGenerateStateMatchesProject(legacyState, project) ? legacyState : null
}

// ============================================
// Main GenerateWorkspace Component
// ============================================
function GenerateWorkspace({ onOpenWorkflowSetup = null }) {
  const { t } = useI18n()
  const awaitingSpendApproval = useAwaitingSpendApproval()
  const {
    currentProjectHandle,
    currentProject,
    saveProject,
    setGenerateWorkspaceState,
  } = useProjectStore()
  const generateWorkspaceProjectScope = useMemo(() => (
    getGenerateWorkspaceProjectScope(currentProjectHandle, currentProject)
  ), [currentProject?.created, currentProject?.name, currentProjectHandle])
  const generateWorkspaceProjectStorageKey = useMemo(() => (
    getGenerateWorkspaceProjectStorageKey(generateWorkspaceProjectScope)
  ), [generateWorkspaceProjectScope])
  const persistedState = useMemo(() => (
    loadPersistedGenerateWorkspaceState(currentProject, currentProjectHandle)
  ), [currentProject?.created, currentProject?.name, currentProjectHandle])

  // UI mode
  // Always opens in Director ('yolo'). A saved 'single' mode is ignored now
  // that the single-workflow view has no visible entry.
  const [generationMode, setGenerationMode] = useState('yolo')

  // Category + workflow selection
  const [category, setCategory] = useState(persistedState?.category || 'video')
  const [workflowId, setWorkflowId] = useState(persistedState?.workflowId || 'wan22-i2v')
  const [selectedWorkflowManifestId, setSelectedWorkflowManifestId] = useState(persistedState?.selectedWorkflowManifestId || persistedState?.workflowId || 'wan22-i2v')
  const [workflowRoute, setWorkflowRoute] = useState(() => {
    // Manifests keep data-level local/cloud routes; the browser shows both
    // under the single "Featured" tab.
    const manifestRoute = getWorkflowManifestByWorkflowId(persistedState?.workflowId || 'wan22-i2v')?.route || 'local'
    return manifestRoute === 'local' || manifestRoute === 'cloud' ? 'featured' : manifestRoute
  })
  const [workflowDetailOpen, setWorkflowDetailOpen] = useState(false)
  const [selectedComfyTemplate, setSelectedComfyTemplate] = useState(null)
  const [importedWorkflowsVersion, setImportedWorkflowsVersion] = useState(0)
  const [latestWorkflowPreview, setLatestWorkflowPreview] = useState(null)

  // Input asset (store ID, will resolve to object)
  const [selectedAssetId, setSelectedAssetId] = useState(persistedState?.selectedAssetId || null)
  const [selectedAsset, setSelectedAsset] = useState(null)
  const [selectedAudioAssetId, setSelectedAudioAssetId] = useState(persistedState?.selectedAudioAssetId || null)
  const [selectedAudioAsset, setSelectedAudioAsset] = useState(null)
  const [selectedAssetFieldIds, setSelectedAssetFieldIds] = useState(
    persistedState?.selectedAssetFieldIds && typeof persistedState.selectedAssetFieldIds === 'object'
      ? persistedState.selectedAssetFieldIds
      : {}
  )
  const [selectedAssetFields, setSelectedAssetFields] = useState({})
  const [templateParameterValues, setTemplateParameterValues] = useState(
    persistedState?.templateParameterValues && typeof persistedState.templateParameterValues === 'object'
      ? persistedState.templateParameterValues
      : {}
  )
  const [activeAssetSlotId, setActiveAssetSlotId] = useState(persistedState?.activeAssetSlotId || 'asset')
  const [frameTime, setFrameTime] = useState(persistedState?.frameTime || 0)

  // Common generation state
  const [prompt, setPrompt] = useState(persistedState?.prompt || '')
  const [negativePrompt, setNegativePrompt] = useState(persistedState?.negativePrompt || 'blurry, low quality, watermark')
  const [seed, setSeed] = useState(persistedState?.seed || Math.floor(Math.random() * 1000000))
  const [selectedTags, setSelectedTags] = useState(persistedState?.selectedTags || [])

  // Video settings
  const [duration, setDuration] = useState(persistedState?.duration || 5)
  const [resolution, setResolution] = useState(persistedState?.resolution || { width: 1280, height: 720 })
  const [imageResolution, setImageResolution] = useState(persistedState?.imageResolution || { width: 1280, height: 720 })
  const [fps, setFps] = useState(persistedState?.fps || 24)
  const [interpolationMultiplier, setInterpolationMultiplier] = useState(persistedState?.interpolationMultiplier || 4)
  const [enableFpsMultiplier, setEnableFpsMultiplier] = useState(persistedState?.enableFpsMultiplier || false)
  const [wanQualityPreset, setWanQualityPreset] = useState(persistedState?.wanQualityPreset || 'balanced')

  // Image edit settings
  const [editSteps, setEditSteps] = useState(persistedState?.editSteps || 40)
  const [editCfg, setEditCfg] = useState(persistedState?.editCfg || 4)
  const [referenceAssetId1, setReferenceAssetId1] = useState(persistedState?.referenceAssetId1 ?? null)
  const [referenceAssetId2, setReferenceAssetId2] = useState(persistedState?.referenceAssetId2 ?? null)
  const [annotationModalOpen, setAnnotationModalOpen] = useState(false)
  const [annotationInitialUrl, setAnnotationInitialUrl] = useState(null)
  const [annotationPreparing, setAnnotationPreparing] = useState(false)
  const annotationBlobUrlRef = useRef(null)

  // Music settings
  const [musicTags, setMusicTags] = useState(persistedState?.musicTags || '')
  const [lyrics, setLyrics] = useState(persistedState?.lyrics || '')
  const [musicDuration, setMusicDuration] = useState(persistedState?.musicDuration || 30)
  const [musicLengthMode, setMusicLengthMode] = useState(persistedState?.musicLengthMode === 'custom' ? 'custom' : 'automatic')
  const [yue2CustomDuration, setYue2CustomDuration] = useState(persistedState?.yue2CustomDuration ?? persistedState?.musicDuration ?? 30)
  const selectedMusicLength = resolveMusicLength({
    backend: workflowId === 'music-gen-yue2' ? 'yue2' : 'ace-step',
    lengthMode: workflowId === 'music-gen-yue2' ? musicLengthMode : undefined,
    durationSeconds: workflowId === 'music-gen-yue2' ? yue2CustomDuration : musicDuration,
  })
  const [bpm, setBpm] = useState(persistedState?.bpm || 120)
  const [keyscale, setKeyscale] = useState(persistedState?.keyscale || 'C major')

  // Director mode state
  const [yoloCreationType, setYoloCreationType] = useState(persistedState?.yoloCreationType || 'ad')
  const [directorSubTab, setDirectorSubTab] = useState('setup')
  const [yoloScript, setYoloScript] = useState(persistedState?.yoloScript || '')
  const [directorFormatExpanded, setDirectorFormatExpanded] = useState(false)
  // Expanded state for the alt-pass shot breakdown list. Toggled per-user;
  // not persisted (these panels should collapse between sessions to keep the
  // textarea as the primary focus).
  const [altPassBreakdownExpanded, setAltPassBreakdownExpanded] = useState(false)
  const [yoloStyleNotes, setYoloStyleNotes] = useState('')
  const [yoloAdProductAssetId, setYoloAdProductAssetId] = useState(persistedState?.yoloAdProductAssetId ?? null)
  const [yoloAdModelAssetId, setYoloAdModelAssetId] = useState(persistedState?.yoloAdModelAssetId ?? null)
  const [yoloAdVoiceoverAssetId, setYoloAdVoiceoverAssetId] = useState(persistedState?.yoloAdVoiceoverAssetId ?? null)
  const [yoloAdProductName, setYoloAdProductName] = useState(persistedState?.yoloAdProductName || '')
  const [yoloAdBrandName, setYoloAdBrandName] = useState(persistedState?.yoloAdBrandName || '')
  const [yoloAdColorPalette, setYoloAdColorPalette] = useState(persistedState?.yoloAdColorPalette || '')
  const [yoloAdLogoConstraints, setYoloAdLogoConstraints] = useState(persistedState?.yoloAdLogoConstraints || '')
  const [yoloAdSpokespersonRole, setYoloAdSpokespersonRole] = useState(persistedState?.yoloAdSpokespersonRole || '')
  const [yoloAdWardrobeNotes, setYoloAdWardrobeNotes] = useState(persistedState?.yoloAdWardrobeNotes || '')
  const [yoloAdFormatPreset, setYoloAdFormatPreset] = useState(persistedState?.yoloAdFormatPreset || YOLO_AD_FORMAT_PRESETS[0]?.id || 'product_demo')
  const [yoloAdPlatformPreset, setYoloAdPlatformPreset] = useState(persistedState?.yoloAdPlatformPreset || YOLO_AD_PLATFORM_PRESETS[0]?.id || 'landscape_16x9')
  const [yoloAdLocalVideoWorkflowId, setYoloAdLocalVideoWorkflowId] = useState(() => {
    const saved = String(persistedState?.yoloAdLocalVideoWorkflowId || '').trim()
    return YOLO_AD_LOCAL_VIDEO_WORKFLOW_OPTIONS.some((option) => option.id === saved)
      ? saved
      : 'ltx23-i2v'
  })
  const [yoloAdConsistency, setYoloAdConsistency] = useState(persistedState?.yoloAdConsistency || 'medium')
  const [yoloTargetDuration, setYoloTargetDuration] = useState(persistedState?.yoloTargetDuration || 30)
  const [yoloShotsPerScene, setYoloShotsPerScene] = useState(persistedState?.yoloShotsPerScene || 3)
  const [yoloAnglesPerShot, setYoloAnglesPerShot] = useState(persistedState?.yoloAnglesPerShot || 2)
  const [yoloTakesPerAngle, setYoloTakesPerAngle] = useState(persistedState?.yoloTakesPerAngle || 1)
  const [yoloPlanSignature, setYoloPlanSignature] = useState(persistedState?.yoloPlanSignature || '')
  const [yoloVideoFps, setYoloVideoFps] = useState(() => {
    const parsed = Number(persistedState?.yoloVideoFps)
    return DIRECTOR_VIDEO_FPS_OPTIONS.includes(parsed) ? parsed : 24
  })
  const [yoloAdStoryboardSource, setYoloAdStoryboardSource] = useState(() => {
    const saved = String(persistedState?.yoloAdStoryboardSource || '').trim().toLowerCase()
    if (saved === 'local' || saved === 'cloud') return saved
    const legacyOverride = String(persistedState?.yoloAdStoryboardRuntimeOverride || '').trim().toLowerCase()
    if (legacyOverride === 'local' || legacyOverride === 'cloud') return legacyOverride
    return persistedState?.yoloAdProfileRuntime === 'cloud' ? 'cloud' : 'local'
  })
  const [yoloAdVideoSource, setYoloAdVideoSource] = useState(() => {
    const saved = String(persistedState?.yoloAdVideoSource || '').trim().toLowerCase()
    if (saved === 'local' || saved === 'cloud') return saved
    const legacyOverride = String(persistedState?.yoloAdVideoRuntimeOverride || '').trim().toLowerCase()
    if (legacyOverride === 'local' || legacyOverride === 'cloud') return legacyOverride
    return persistedState?.yoloAdProfileRuntime === 'cloud' ? 'cloud' : 'local'
  })
  const [yoloAdStoryboardTier, setYoloAdStoryboardTier] = useState(() => {
    const saved = String(persistedState?.yoloAdStoryboardTier || '').trim().toLowerCase()
    if (saved === 'low' || saved === 'quality') return saved
    if (saved === 'draft') return 'low'
    if (saved === 'balanced' || saved === 'premium') return 'quality'
    const legacyProfile = String(persistedState?.yoloQualityProfile || '').trim().toLowerCase()
    if (legacyProfile === 'draft') return 'low'
    if (legacyProfile === 'balanced' || legacyProfile === 'premium') return 'quality'
    return 'low'
  })
  const [yoloAdVideoTier, setYoloAdVideoTier] = useState(() => {
    const saved = String(persistedState?.yoloAdVideoTier || '').trim().toLowerCase()
    if (saved === 'low' || saved === 'quality') return saved
    if (saved === 'draft') return 'low'
    if (saved === 'balanced' || saved === 'premium') return 'quality'
    const legacyProfile = String(persistedState?.yoloQualityProfile || '').trim().toLowerCase()
    if (legacyProfile === 'draft') return 'low'
    if (legacyProfile === 'balanced' || legacyProfile === 'premium') return 'quality'
    return 'low'
  })
  const [yoloPlan, setYoloPlan] = useState(() => normalizePersistedYoloPlan(persistedState?.yoloPlan || []))

  // Director Mode Music Video state.
  // Schema mirrors the Ad script-first pattern: one big director script is the
  // source of truth for shot breakdown + per-shot prompts, with side inputs
  // for audio, lyrics, artist reference, and top-level style continuity notes.
  // Ad Creation state is completely independent (yoloAd*) — do not cross
  // the streams when editing either side.
  const [yoloMusicAudioAssetId, setYoloMusicAudioAssetId] = useState(persistedState?.yoloMusicAudioAssetId || null)
  const [yoloMusicAudioKind, setYoloMusicAudioKind] = useState(persistedState?.yoloMusicAudioKind || 'mixed_track')
  const [yoloMusicAsrLanguage, setYoloMusicAsrLanguage] = useState(persistedState?.yoloMusicAsrLanguage || 'English')
  // Lyrics field accepts plain text, SRT, or LRC — auto-detected by
  // detectTimedLyricsFormat. When the paste is SRT/LRC the planner uses real
  // per-line timings (tier 2 of audioStart resolution); when it's plain
  // text we fall back to the legacy tagged/linear-estimate path.
  //
  // `yoloMusicLyrics` is the generated timing output area. Plain source lyrics
  // live separately in `yoloMusicProvidedLyrics` when the user opts into the
  // alignment flow.
  // One-time migration: a Phase 8a intermediate state used a separate
  // `yoloMusicLyricsSrt` textarea. If an old persisted blob has that field
  // populated while the plain `yoloMusicLyrics` is empty, we promote the
  // SRT into the main lyrics slot so the format auto-detect picks it up.
  // If both were populated we keep the SRT as the generated output and move
  // the plain lyrics into the opt-in source input.
  const [yoloMusicLyrics, setYoloMusicLyrics] = useState(() => {
    const plain = String(persistedState?.yoloMusicLyrics || '')
    const legacySrt = String(persistedState?.yoloMusicLyricsSrt || '')
    if (detectTimedLyricsFormat(plain) === 'srt' || detectTimedLyricsFormat(plain) === 'lrc') return plain
    if (legacySrt.trim()) return legacySrt
    return ''
  })
  const [yoloMusicProvidedLyrics, setYoloMusicProvidedLyrics] = useState(() => {
    const plain = String(persistedState?.yoloMusicLyrics || '')
    if (detectTimedLyricsFormat(plain) === 'srt' || detectTimedLyricsFormat(plain) === 'lrc') return ''
    return plain
  })
  const [yoloMusicAlignProvidedLyrics, setYoloMusicAlignProvidedLyrics] = useState(() => {
    const plain = String(persistedState?.yoloMusicLyrics || '')
    return detectTimedLyricsFormat(plain) === 'srt' || detectTimedLyricsFormat(plain) === 'lrc'
  })
  // Song parts (verse, chorus, ...) and "check this line" marks for the song
  // screen. Line numbers refer to the timed lyrics in `yoloMusicLyrics`.
  const [yoloMusicSongMap, setYoloMusicSongMap] = useState(() => (
    persistedState?.yoloMusicSongMap && typeof persistedState.yoloMusicSongMap === 'object' ? persistedState.yoloMusicSongMap : null
  ))
  const [yoloMusicConcept, setYoloMusicConcept] = useState(persistedState?.yoloMusicConcept || '')
  const [yoloMusicStyleNotes, setYoloMusicStyleNotes] = useState(persistedState?.yoloMusicStyleNotes || '')
  // Director script in the ad format (Scene/Shot/Shot type/Keyframe prompt/
  // Motion prompt/Camera/Length + optional Lyric moment). Parsed by
  // buildMusicVideoPlanFromScript. Empty by default — users click "Start from
  // template" or paste their own.
  const [yoloMusicScript, setYoloMusicScript] = useState(persistedState?.yoloMusicScript || '')
  // Alt-pass script library. Each alt script is a second-unit coverage pass
  // of the same song — alt performance (different setting), environmental
  // b-roll (no performers), or detail b-roll (macro inserts). They all share
  // the master's song/cast/concept context but get their own script blob.
  //
  // Shape: [{ id, passType, label, variantDescriptor, script, createdAt,
  //          plan, planSignature, planWarnings }]
  //   - passType: 'alt_performance' | 'environmental_broll' | 'detail_broll'
  //   - variantDescriptor: only meaningful for 'alt_performance' (e.g. "Jake in the car at night")
  //   - label: user-visible tab name; auto-derived on create, editable later
  //   - script: the pasted-back LLM output for this pass (empty until pasted)
  //   - plan: normalized scenes[] produced by "Build Plan" on the alt tab;
  //           empty until the user explicitly builds. Persisted.
  //   - planSignature: signature at the time of last build; compared against
  //                    makeMusicPlanSignature({ script: alt.script }) to detect
  //                    "script edited since build" → stale-plan banner. Persisted.
  //   - planWarnings: transient warnings surfaced by the last build. NOT
  //                    persisted (matches master behavior); regenerated on
  //                    rebuild. Always hydrated as [] on load.
  //
  // Each alt slot now owns its own plan state. The active-target dispatcher
  // (yoloMusicActiveTargetId = null means master, else alt.id) routes plan
  // reads/writes to the right place, so the existing storyboard + shot editor
  // + generation flow can operate on an alt pass without any code that knows
  // "oh we're on an alt" — it just reads yoloActivePlan.
  const [yoloMusicAltScripts, setYoloMusicAltScripts] = useState(() => {
    const saved = Array.isArray(persistedState?.yoloMusicAltScripts) ? persistedState.yoloMusicAltScripts : []
    return saved
      .map((entry, idx) => ({
        id: String(entry?.id || `alt-script-${Date.now()}-${idx}`),
        passType: String(entry?.passType || 'alt_performance'),
        label: String(entry?.label || '').slice(0, 80),
        variantDescriptor: String(entry?.variantDescriptor || ''),
        script: String(entry?.script || ''),
        createdAt: Number(entry?.createdAt) || Date.now(),
        plan: normalizePersistedYoloPlan(Array.isArray(entry?.plan) ? entry.plan : []),
        planSignature: String(entry?.planSignature || ''),
        planWarnings: [],
      }))
      .filter((entry) => entry.passType && entry.label)
  })
  // Null → viewing/editing the master script. Otherwise the id of an alt
  // script. Kept out of persistence so the tab selection resets to Master
  // on a fresh page load; alt scripts themselves survive.
  const [yoloMusicActiveScriptId, setYoloMusicActiveScriptId] = useState(null)
  // Legacy single-artist reference — still honored as a fallback when the
  // cast roster (below) is empty. Phase 6 surfaced it as "Artist Reference";
  // phase 7 treats it as an auto-seeded cast[0] so multi-singer scripts can
  // extend past a single performer.
  const [yoloMusicArtistAssetId, setYoloMusicArtistAssetId] = useState(persistedState?.yoloMusicArtistAssetId ?? null)
  // Cast roster — an ordered list of named performers (singer, duet partner,
  // backing vocalist, band member...). Each entry is:
  //   { id, slug, label, assetId, role, notes }
  // Scripts reference cast members via `Artist: rose`, `Artist: both`, or
  // lyric `[Rose]` / `[Rose, Jake]` tag lines. When a shot can't resolve an
  // explicit name, it falls back to cast[0] (the "default lead").
  const [yoloMusicCast, setYoloMusicCast] = useState(() => {
    const saved = Array.isArray(persistedState?.yoloMusicCast) ? persistedState.yoloMusicCast : []
    return saved
      .map((entry, idx) => ({
        id: String(entry?.id || `cast-${Date.now()}-${idx}`),
        slug: String(entry?.slug || '').trim(),
        label: String(entry?.label || '').trim(),
        assetId: entry?.assetId ?? null,
        role: String(entry?.role || 'lead'),
        notes: String(entry?.notes || '').trim(),
      }))
      .filter((entry) => entry.assetId || entry.label || entry.slug)
  })
  // Places: named locations with one picture each, beside the cast.
  const [yoloMusicPlaces, setYoloMusicPlaces] = useState(() => normalizePlaces(persistedState?.yoloMusicPlaces))
  const [yoloMusicTargetDuration, setYoloMusicTargetDuration] = useState(persistedState?.yoloMusicTargetDuration || 30)
  const [yoloMusicQualityProfile, setYoloMusicQualityProfile] = useState(persistedState?.yoloMusicQualityProfile || 'balanced')
  const [yoloMusicKeyframeWorkflowId, setYoloMusicKeyframeWorkflowId] = useState(() => {
    const saved = String(persistedState?.yoloMusicKeyframeWorkflowId || '').trim()
    if (saved === 'z-image-turbo') return 'image-edit'
    if (YOLO_MUSIC_KEYFRAME_WORKFLOW_OPTIONS.some((option) => option.id === saved)) return saved
    const legacyProfileId = String(persistedState?.yoloMusicQualityProfile || '').trim()
    const legacyWorkflowId = String(YOLO_MUSIC_PROFILES[legacyProfileId]?.storyboardWorkflowId || '').trim()
    if (YOLO_MUSIC_KEYFRAME_WORKFLOW_OPTIONS.some((option) => option.id === legacyWorkflowId)) return legacyWorkflowId
    if (legacyProfileId === 'draft') return 'image-edit'
    // New music videos start on the light local model.
    return FLUX2_KLEIN_WORKFLOW_ID
  })
  const [yoloMusicCustomKeyframeWorkflow, setYoloMusicCustomKeyframeWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.yoloMusicCustomKeyframeWorkflow)
  ))
  const [yoloMusicCustomVideoWorkflow, setYoloMusicCustomVideoWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.yoloMusicCustomVideoWorkflow)
  ))
  const [yoloAdCustomKeyframeWorkflow, setYoloAdCustomKeyframeWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.yoloAdCustomKeyframeWorkflow)
  ))
  const [customGenerateImageWorkflow, setCustomGenerateImageWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.customGenerateImageWorkflow)
  ))
  const [customGenerateVideoWorkflow, setCustomGenerateVideoWorkflow] = useState(() => (
    normalizeCustomKeyframeWorkflow(persistedState?.customGenerateVideoWorkflow)
  ))
  const [customWorkflowBridgeTarget, setCustomWorkflowBridgeTarget] = useState('music-keyframe')
  const [yoloMusicCustomKeyframeBridgeStatus, setYoloMusicCustomKeyframeBridgeStatus] = useState(() => (
    normalizeComfyStudioBridgeStatus()
  ))
  const [yoloMusicCustomKeyframeBridgeBusy, setYoloMusicCustomKeyframeBridgeBusy] = useState(false)
  const [yoloMusicVideoWorkflowId, setYoloMusicVideoWorkflowId] = useState(() => {
    const saved = String(persistedState?.yoloMusicVideoWorkflowId || '').trim()
    return YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS.some((option) => option.id === saved)
      ? saved
      : YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS[0]?.id || MUSIC_VIDEO_SHOT_WORKFLOW_ID
  })
  // Best (20 steps) or Fast (8 steps with the turbo add-on) for local MiniMax H3.
  const [yoloMusicVideoQuality, setYoloMusicVideoQuality] = useState(() => normalizeH3Quality(persistedState?.yoloMusicVideoQuality))
  const [yoloMusicCloudVideoLevel, setYoloMusicCloudVideoLevel] = useState(() => normalizeH3CloudLevel(persistedState?.yoloMusicCloudVideoLevel))
  const [yoloMusicPlan, setYoloMusicPlan] = useState(() => normalizePersistedYoloPlan(persistedState?.yoloMusicPlan || []))
  const [yoloMusicPlanSignature, setYoloMusicPlanSignature] = useState(persistedState?.yoloMusicPlanSignature || '')
  const [yoloMusicAgentSession, setYoloMusicAgentSession] = useState(() => (
    normalizeMusicVideoAgentSession(persistedState?.yoloMusicAgentSession)
  ))
  // Planner warnings surfaced next to the build button: unresolved Artist: /
  // [Name] tags, too-many-artists overflow, etc. Advisory — does not block.
  const [yoloMusicPlanWarnings, setYoloMusicPlanWarnings] = useState([])

  // Generation queue state
  const [generationQueue, setGenerationQueue] = useState(() => loadPersistedGenerationQueue())
  const [generationCompletionSoundSettings, setGenerationCompletionSoundSettingsState] = useState(() => (
    getGenerationCompletionSoundSettings()
  ))
  const [activeJobId, setActiveJobId] = useState(null)
  const publishGenerationMonitorQueue = useGenerationMonitorStore((state) => state.publishQueue)
  const resetGenerationMonitor = useGenerationMonitorStore((state) => state.reset)
  const processingRef = useRef(false)
  const queueRef = useRef([])
  const startedJobIdsRef = useRef(new Set())
  const queuePausedRef = useRef(false)
  const consecutiveRapidFailsRef = useRef(0)
  const lastJobFinishTimeRef = useRef(0)
  const generationCompletionSoundSettingsRef = useRef(generationCompletionSoundSettings)
  const queueCompletionSoundInitializedRef = useRef(false)
  const previousNonTerminalQueueCountRef = useRef(0)
  const lastQueueCompletionSoundSignatureRef = useRef('')
  const RAPID_FAIL_THRESHOLD_MS = 5000
  const MAX_CONSECUTIVE_RAPID_FAILS = 3
  const MIN_JOB_INTERVAL_MS = 2000
  const [formError, setFormError] = useState(null)
  const [formErrorCopyStatus, setFormErrorCopyStatus] = useState('')
  const [creatingStoryboardPdf, setCreatingStoryboardPdf] = useState(false)
  const [yoloMusicAudioImporting, setYoloMusicAudioImporting] = useState(false)
  const [yoloMusicCastImageImporting, setYoloMusicCastImageImporting] = useState(false)
  const [yoloMusicTranscribingSrt, setYoloMusicTranscribingSrt] = useState(false)
  const [yoloMusicTranscriptionStatus, setYoloMusicTranscriptionStatus] = useState('')
  const [confirmDialog, setConfirmDialog] = useState(null) // { title, message, confirmLabel, cancelLabel, tone }
  const confirmResolverRef = useRef(null)
  const [openWorkflowHint, setOpenWorkflowHint] = useState('')
  const [yoloDependencyCheckInProgress, setYoloDependencyCheckInProgress] = useState(false)
  const [yoloDependencyPanel, setYoloDependencyPanel] = useState({
    status: 'idle',
    byWorkflow: {},
    checkedAt: 0,
    error: '',
  })
  const yoloDependencyPanelVersionRef = useRef(0)
  const [dependencyCheck, setDependencyCheck] = useState({
    status: 'idle',
    hasPack: false,
    hasBlockingIssues: false,
    missingNodes: [],
    missingModels: [],
    unresolvedModels: [],
    missingAuth: false,
    error: '',
    pack: null,
    checkedAt: 0,
    workflowId: '',
  })
  const dependencyCheckVersionRef = useRef(0)
  const [apiKeyDialogOpen, setApiKeyDialogOpen] = useState(false)
  const [comfyLogExpanded, setComfyLogExpanded] = useState(false)
  const [comfyLogLines, setComfyLogLines] = useState([])
  const [rightSidebarCollapsed, setRightSidebarCollapsed] = useState(false)
  const [workflowInfoExpanded, setWorkflowInfoExpanded] = useState(true)
  const comfyLogEndRef = useRef(null)
  const importedMediaSignaturesRef = useRef(new Set())
  const storyboardPdfBatchesRef = useRef(new Map())
  const COMFY_LOG_MAX = 400
  const addComfyLog = useCallback((type, msg) => {
    const ts = new Date().toLocaleTimeString('en-GB', { hour12: false })
    setComfyLogLines(prev => {
      const next = [...prev, { ts, type, msg }]
      return next.slice(-COMFY_LOG_MAX)
    })
  }, [])

  // Hooks
  const { isConnected, wsConnected, queueCount, recheckConnection, checkHttpConnection } = useComfyUI()
  const { addAsset, generateName, assets } = useAssetsStore()
  const timelineTracks = useTimelineStore((s) => s.tracks)
  const timelineAddTextClip = useTimelineStore((s) => s.addTextClip)
  const timelineAddTrack = useTimelineStore((s) => s.addTrack)
  const timelineAddClip = useTimelineStore((s) => s.addClip)
  const timelineFps = useTimelineStore((s) => s.timelineFps)
  const frameForAI = useFrameForAIStore((s) => s.frame)
  const clearFrameForAI = useFrameForAIStore((s) => s.clearFrame)
  const appliedStagedFrame = useRef(null)
  const workflowNormalizationFrame = useRef(null)
  const durationNormalizationFrame = useRef(null)
  const resolutionNormalizationFrame = useRef(null)
  const preparedGenerationReviews = useMemo(() => createPreparedGenerationReviews(), [])

  // ComfyUI launcher state (drives gating banner and auto-dispatch behavior)
  const [launcherState, setLauncherState] = useState(() => (
    isComfyLauncherAvailable() ? getComfyLauncherSnapshot() : null
  ))
  useEffect(() => {
    if (!isComfyLauncherAvailable()) return undefined
    return subscribeComfyLauncherState((next) => setLauncherState(next))
  }, [])
  // When the launcher reports the process is up, immediately re-check the
  // ComfyUI HTTP/WebSocket so the queue can drain without waiting for the next
  // 10-30s polling tick.
  useEffect(() => {
    if (!launcherState) return
    if (launcherState.state === 'running' || launcherState.state === 'external') {
      void recheckConnection?.()
    }
  }, [launcherState?.state, recheckConnection])

  const launcherIsBooting = Boolean(launcherState && (launcherState.state === 'starting' || launcherState.state === 'stopping'))
  const launcherCanAutoStart = Boolean(launcherState
    && (launcherState.state === 'idle' || launcherState.state === 'stopped' || launcherState.state === 'crashed')
    && launcherState.launcherScript)
  const launcherWaitingForExternal = Boolean(launcherState && launcherState.state === 'external' && !isConnected)
  const showComfyGatingBanner = !isConnected && (launcherIsBooting || launcherWaitingForExternal || launcherCanAutoStart)
  const allowQueueWhileWaiting = !isConnected && (launcherIsBooting || launcherCanAutoStart || launcherWaitingForExternal)

  // When opened with a timeline frame, switch to the frame's staged
  // category/workflow and use that frame as input. MCP prepare can stage an
  // image-category request (e.g. image-edit consuming the frame), so honor
  // the frame's category instead of forcing video — forcing video here
  // stomped staged image requests (#86). Frames without a category (the
  // in-app "use frame" flows) keep the historical video default.
  const applyStagedFrame = useCallback((frame) => {
    if (frame && appliedStagedFrame.current !== frame) {
      const nextCategory = String(frame.category || 'video').trim().toLowerCase() || 'video'
      const nextWorkflowId = String(frame.workflowId || '').trim()
        || (nextCategory === 'image' ? 'image-edit' : 'wan22-i2v')
      const manifest = getWorkflowManifestByWorkflowId(nextWorkflowId)
      setGenerationMode('single')
      setCategory(nextCategory)
      setWorkflowId(nextWorkflowId)
      if (manifest) {
        setSelectedWorkflowManifestId(manifest.id)
        setWorkflowRoute(manifest.route || 'local')
      }
      if (frame.source === 'mcp') {
        setWorkflowDetailOpen(true)
        setSelectedAssetId(null)
        setSelectedAsset(null)
        if (typeof frame.prompt === 'string') { setPrompt(frame.prompt); setSelectedTags([]) }
        if (typeof frame.negativePrompt === 'string') setNegativePrompt(frame.negativePrompt)
        const settings = frame.generationSettings || {}
        if (settings.durationSeconds !== undefined) setDuration(settings.durationSeconds)
        if (settings.fps !== undefined) setFps(settings.fps)
        if (settings.resolution) {
          setResolution(settings.resolution)
          if (nextCategory === 'image') setImageResolution(settings.resolution)
        }
        if (Object.prototype.hasOwnProperty.call(settings, 'audio') || manifest?.requiresAudio) {
          const asset = useAssetsStore.getState().assets.find(item => item.id === settings.audio?.assetId && item.type === 'audio') || null
          setSelectedAudioAssetId(asset?.id || null)
          setSelectedAudioAsset(asset)
        }
      }
      setFormError(null)
      appliedStagedFrame.current = frame
      return true
    }
    return false
  }, [])
  useEffect(() => { applyStagedFrame(frameForAI) }, [applyStagedFrame, frameForAI])

  useEffect(() => {
    const handler = (event) => {
      const frame = useFrameForAIStore.getState().frame
      if (applyStagedFrame(frame)) addComfyLog('status', `MCP staged ${getWorkflowDisplayLabel(frame.workflowId) || frame.workflowId}. Review the exact settings and conditioning audio before queueing.`)
    }
    window.addEventListener('comfystudio-mcp-prepare-generation', handler)
    return () => window.removeEventListener('comfystudio-mcp-prepare-generation', handler)
  }, [addComfyLog, applyStagedFrame])

  // Restore selected asset from ID when assets are available
  useEffect(() => {
    if (selectedAssetId && assets.length > 0) {
      const asset = assets.find(a => a.id === selectedAssetId)
      if (asset) {
        setSelectedAsset(asset)
      } else {
        // Asset no longer exists, clear selection
        setSelectedAssetId(null)
        setSelectedAsset(null)
      }
    }
  }, [selectedAssetId, assets])

  useEffect(() => {
    if (selectedAudioAssetId && assets.length > 0) {
      const asset = assets.find(a => a.id === selectedAudioAssetId && a.type === 'audio')
      if (asset) {
        setSelectedAudioAsset(asset)
      } else {
        setSelectedAudioAssetId(null)
        setSelectedAudioAsset(null)
      }
    } else if (!selectedAudioAssetId) {
      setSelectedAudioAsset(null)
    }
  }, [selectedAudioAssetId, assets])

  useEffect(() => {
    const nextFields = {}
    let changed = false
    for (const [fieldId, assetId] of Object.entries(selectedAssetFieldIds || {})) {
      if (!assetId) continue
      const asset = assets.find((entry) => entry.id === assetId) || null
      if (asset) {
        nextFields[fieldId] = asset
      } else {
        changed = true
      }
    }
    setSelectedAssetFields(nextFields)
    if (changed) {
      setSelectedAssetFieldIds((prev) => {
        const nextIds = {}
        for (const [fieldId, assetId] of Object.entries(prev || {})) {
          if (assetId && assets.some((entry) => entry.id === assetId)) nextIds[fieldId] = assetId
        }
        return nextIds
      })
    }
  }, [selectedAssetFieldIds, assets])

  // Persist state to localStorage whenever it changes
  useEffect(() => {
    try {
      const stateToSave = {
        version: 2,
        projectScope: generateWorkspaceProjectScope,
        generationMode,
        category,
        workflowId,
        selectedWorkflowManifestId,
        workflowRoute,
        selectedAssetId,
        selectedAudioAssetId,
        selectedAssetFieldIds,
        templateParameterValues,
        activeAssetSlotId,
        frameTime,
        prompt,
        negativePrompt,
        seed,
        selectedTags,
        duration,
        resolution,
        imageResolution,
        fps,
        interpolationMultiplier,
        enableFpsMultiplier,
        wanQualityPreset,
        editSteps,
        editCfg,
        referenceAssetId1,
        referenceAssetId2,
        musicTags,
        lyrics,
        musicDuration,
        musicLengthMode,
        yue2CustomDuration,
        bpm,
        keyscale,
        yoloCreationType,
        yoloScript,
        yoloAdProductAssetId,
        yoloAdModelAssetId,
        yoloAdVoiceoverAssetId,
        yoloAdProductName,
        yoloAdBrandName,
        yoloAdColorPalette,
        yoloAdLogoConstraints,
        yoloAdSpokespersonRole,
        yoloAdWardrobeNotes,
        yoloAdFormatPreset,
        yoloAdPlatformPreset,
        yoloAdLocalVideoWorkflowId,
        yoloAdConsistency,
        yoloTargetDuration,
        yoloShotsPerScene,
        yoloAnglesPerShot,
        yoloTakesPerAngle,
        yoloPlanSignature,
        yoloVideoFps,
        yoloAdStoryboardSource,
        yoloAdVideoSource,
        yoloAdStoryboardTier,
        yoloAdVideoTier,
        yoloPlan,
        yoloMusicAudioAssetId,
        yoloMusicAudioKind,
        yoloMusicAsrLanguage,
        yoloMusicLyrics,
        yoloMusicProvidedLyrics,
        yoloMusicAlignProvidedLyrics,
        yoloMusicSongMap,
        yoloMusicConcept,
        yoloMusicStyleNotes,
        yoloMusicScript,
        yoloMusicAltScripts,
        yoloMusicArtistAssetId,
        yoloMusicCast,
        yoloMusicPlaces,
        yoloMusicTargetDuration,
        yoloMusicQualityProfile,
        yoloMusicKeyframeWorkflowId,
        yoloMusicCustomKeyframeWorkflow,
        yoloMusicCustomVideoWorkflow,
        yoloAdCustomKeyframeWorkflow,
        customGenerateImageWorkflow,
        customGenerateVideoWorkflow,
        yoloMusicVideoWorkflowId,
        yoloMusicVideoQuality,
        yoloMusicCloudVideoLevel,
        yoloMusicPlan,
        yoloMusicPlanSignature,
        yoloMusicAgentSession,
      }
      if (generateWorkspaceProjectStorageKey && typeof localStorage !== 'undefined') {
        localStorage.setItem(generateWorkspaceProjectStorageKey, JSON.stringify(stateToSave))
      }
      setGenerateWorkspaceState?.(stateToSave)
    } catch (error) {
      console.error('Failed to save Generate workspace state:', error)
    }
  }, [
    generateWorkspaceProjectScope,
    generateWorkspaceProjectStorageKey,
    setGenerateWorkspaceState,
    generationMode,
    category,
    workflowId,
    selectedWorkflowManifestId,
    workflowRoute,
    selectedAssetId,
    selectedAudioAssetId,
    selectedAssetFieldIds,
    templateParameterValues,
    activeAssetSlotId,
    frameTime,
    prompt,
    negativePrompt,
    seed,
    selectedTags,
    duration,
    resolution,
    imageResolution,
    fps,
    interpolationMultiplier,
    enableFpsMultiplier,
    wanQualityPreset,
    editSteps,
    editCfg,
    referenceAssetId1,
    referenceAssetId2,
    musicTags,
    lyrics,
    musicDuration,
    musicLengthMode,
    yue2CustomDuration,
    bpm,
    keyscale,
    yoloCreationType,
    yoloScript,
    yoloAdProductAssetId,
    yoloAdModelAssetId,
    yoloAdVoiceoverAssetId,
    yoloAdProductName,
    yoloAdBrandName,
    yoloAdColorPalette,
    yoloAdLogoConstraints,
    yoloAdSpokespersonRole,
    yoloAdWardrobeNotes,
    yoloAdFormatPreset,
    yoloAdPlatformPreset,
    yoloAdLocalVideoWorkflowId,
    yoloAdConsistency,
    yoloTargetDuration,
    yoloShotsPerScene,
    yoloAnglesPerShot,
    yoloTakesPerAngle,
    yoloPlanSignature,
    yoloVideoFps,
    yoloAdStoryboardSource,
    yoloAdVideoSource,
    yoloAdStoryboardTier,
    yoloAdVideoTier,
    yoloPlan,
    yoloMusicAudioAssetId,
    yoloMusicAudioKind,
    yoloMusicAsrLanguage,
    yoloMusicLyrics,
    yoloMusicProvidedLyrics,
    yoloMusicAlignProvidedLyrics,
    yoloMusicSongMap,
    yoloMusicConcept,
    yoloMusicStyleNotes,
    yoloMusicScript,
    yoloMusicAltScripts,
    yoloMusicArtistAssetId,
    yoloMusicCast,
    yoloMusicPlaces,
    yoloMusicTargetDuration,
    yoloMusicQualityProfile,
    yoloMusicKeyframeWorkflowId,
    yoloMusicCustomKeyframeWorkflow,
    yoloMusicCustomVideoWorkflow,
    yoloAdCustomKeyframeWorkflow,
    customGenerateImageWorkflow,
    customGenerateVideoWorkflow,
    yoloMusicVideoWorkflowId,
    yoloMusicVideoQuality,
    yoloMusicCloudVideoLevel,
    yoloMusicPlan,
    yoloMusicPlanSignature,
    yoloMusicAgentSession,
  ])

  // Keep queue ref in sync
  useEffect(() => {
    queueRef.current = generationQueue
  }, [generationQueue])

  useEffect(() => {
    publishGenerationMonitorQueue({
      jobs: generationQueue,
      activeJobId,
      isConnected,
      owner: generationQueueOwner(currentProjectHandle, currentProject),
    })
  }, [activeJobId, generationQueue, isConnected, publishGenerationMonitorQueue, currentProjectHandle, currentProject?.id, currentProject?.created, currentProject?.name])

  useEffect(() => () => {
    resetGenerationMonitor()
  }, [resetGenerationMonitor])

  useEffect(() => {
    generationCompletionSoundSettingsRef.current = generationCompletionSoundSettings
  }, [generationCompletionSoundSettings])

  useEffect(() => {
    const handleCompletionSoundSettingsChanged = (event) => {
      const nextSettings = event?.detail || getGenerationCompletionSoundSettings()
      generationCompletionSoundSettingsRef.current = nextSettings
      setGenerationCompletionSoundSettingsState(nextSettings)
    }

    window.addEventListener(GENERATION_COMPLETION_SOUND_CHANGED_EVENT, handleCompletionSoundSettingsChanged)
    return () => {
      window.removeEventListener(GENERATION_COMPLETION_SOUND_CHANGED_EVENT, handleCompletionSoundSettingsChanged)
    }
  }, [])

  useEffect(() => {
    const nonTerminalCount = generationQueue.filter((job) => (
      NON_TERMINAL_JOB_STATUSES.includes(job.status)
    )).length
    const terminalJobs = generationQueue.filter((job) => job.status === 'done' || job.status === 'error')
    const terminalSignature = terminalJobs
      .map((job) => [
        job.id,
        job.status,
        Array.isArray(job.resultAssetIds) ? job.resultAssetIds.join(',') : '',
        job.error || '',
      ].join(':'))
      .join('|')

    if (!queueCompletionSoundInitializedRef.current) {
      queueCompletionSoundInitializedRef.current = true
      previousNonTerminalQueueCountRef.current = nonTerminalCount
      lastQueueCompletionSoundSignatureRef.current = terminalSignature
      return
    }

    if (
      previousNonTerminalQueueCountRef.current > 0
      && nonTerminalCount === 0
      && terminalJobs.length > 0
      && terminalSignature
      && terminalSignature !== lastQueueCompletionSoundSignatureRef.current
    ) {
      playGenerationCompletionSound(generationCompletionSoundSettingsRef.current)
      lastQueueCompletionSoundSignatureRef.current = terminalSignature
    }

    previousNonTerminalQueueCountRef.current = nonTerminalCount
  }, [generationQueue])

  useEffect(() => {
    try {
      const jobsToPersist = generationQueue
        .filter((job) => RECOVERABLE_JOB_STATUSES.has(job.status))
        .map(sanitizeGenerationJobForStorage)
        .filter(Boolean)
        .slice(-PERSISTED_GENERATION_QUEUE_LIMIT)
      if (jobsToPersist.length === 0) {
        localStorage.removeItem(GENERATION_QUEUE_STORAGE_KEY)
      } else {
        localStorage.setItem(GENERATION_QUEUE_STORAGE_KEY, JSON.stringify(jobsToPersist))
      }
    } catch (error) {
      console.error('Failed to persist generation queue:', error)
    }
  }, [generationQueue])

  useEffect(() => {
    const restoredCount = generationQueue.filter((job) => job.restoredFromLedger).length
    if (restoredCount > 0) {
      addComfyLog('status', `Restored ${restoredCount} unfinished generation job${restoredCount === 1 ? '' : 's'} from the local ledger`)
    }
  }, [])

  // Open annotation modal with current input image (or extracted video frame)
  const openAnnotationModal = useCallback(async () => {
    if (annotationBlobUrlRef.current) {
      URL.revokeObjectURL(annotationBlobUrlRef.current)
      annotationBlobUrlRef.current = null
    }
    if (!selectedAsset) {
      setAnnotationInitialUrl(null)
      setAnnotationModalOpen(true)
      return
    }
    if (selectedAsset.type === 'image') {
      setAnnotationInitialUrl(selectedAsset.url)
      setAnnotationModalOpen(true)
      return
    }
    if (selectedAsset.type === 'video') {
      setAnnotationPreparing(true)
      try {
        const file = await extractFrameAsFile(selectedAsset.url, frameTime || 0, `frame_${Date.now()}.png`)
        const url = URL.createObjectURL(file)
        annotationBlobUrlRef.current = url
        setAnnotationInitialUrl(url)
        setAnnotationModalOpen(true)
      } catch (e) {
        console.error('Failed to extract frame for annotation', e)
      }
      setAnnotationPreparing(false)
    } else {
      setAnnotationInitialUrl(null)
      setAnnotationModalOpen(true)
    }
  }, [selectedAsset, frameTime])

  const closeAnnotationModal = useCallback(() => {
    setAnnotationModalOpen(false)
    if (annotationBlobUrlRef.current) {
      URL.revokeObjectURL(annotationBlobUrlRef.current)
      annotationBlobUrlRef.current = null
    }
  }, [])

  const handleAnnotationUseAsRef = useCallback((blob, slot) => {
    const url = URL.createObjectURL(blob)
    const name = `Annotated ref ${slot}_${Date.now()}.png`
    const newAsset = addAsset({ name, type: 'image', url })
    if (slot === 1) setReferenceAssetId1(newAsset.id)
    if (slot === 2) setReferenceAssetId2(newAsset.id)
  }, [addAsset])

  const currentCategoryWorkflows = useMemo(
    () => WORKFLOWS[category] || [],
    [category]
  )

  // Current workflow info
  const currentWorkflow = useMemo(() => {
    const staticMatch = currentCategoryWorkflows.find((workflow) => workflow.id === workflowId)
    if (staticMatch) return staticMatch
    // Imported templates aren't in the static category lists — synthesize
    // their info from the manifest so the sidebar doesn't show a builtin's.
    const importedManifest = getImportedManifestByWorkflowId(workflowId)
    if (importedManifest) {
      return {
        id: importedManifest.workflowId,
        label: importedManifest.title,
        category: importedManifest.outputType === 'audio' ? 'audio' : importedManifest.outputType === 'image' ? 'image' : 'video',
        needsImage: Boolean(importedManifest.needsImage),
        description: importedManifest.description,
      }
    }
    return currentCategoryWorkflows[0]
    // eslint-disable-next-line react-hooks/exhaustive-deps -- importedWorkflowsVersion invalidates the registry lookup
  }, [currentCategoryWorkflows, workflowId, importedWorkflowsVersion])
  const errorReportWorkflow = useMemo(() => {
    const isMusicKeyframeError = generationMode === 'yolo'
      && yoloCreationType === 'music'
      && /\b(?:keyframe|storyboard|input image|cast\/reference image)\b/i.test(String(formError || ''))
    if (!isMusicKeyframeError) return currentWorkflow

    const keyframeWorkflowId = String(yoloMusicKeyframeWorkflowId || '').trim()
    if (keyframeWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID) {
      return {
        id: keyframeWorkflowId,
        label: yoloMusicCustomKeyframeWorkflow?.name || 'Custom keyframe workflow',
      }
    }
    return {
      id: keyframeWorkflowId || 'unknown',
      label: getWorkflowDisplayLabel(keyframeWorkflowId) || keyframeWorkflowId || 'Unknown keyframe workflow',
    }
  }, [
    currentWorkflow,
    formError,
    generationMode,
    yoloCreationType,
    yoloMusicCustomKeyframeWorkflow?.name,
    yoloMusicKeyframeWorkflowId,
  ])
  const formErrorTroubleshootingHints = useMemo(
    () => buildGenerationErrorTroubleshootingHints(formError),
    [formError]
  )
  useEffect(() => {
    setFormErrorCopyStatus('')
  }, [formError])
  const handleCopyFormError = useCallback(async () => {
    if (!formError) return
    const text = buildGenerationErrorClipboardText({
      errorText: formError,
      hints: formErrorTroubleshootingHints,
      workflow: errorReportWorkflow,
      generationMode,
    })
    try {
      await copyTextToClipboard(text)
      setFormErrorCopyStatus('Copied')
      setTimeout(() => setFormErrorCopyStatus(''), 1600)
    } catch {
      setFormErrorCopyStatus('Copy failed')
      setTimeout(() => setFormErrorCopyStatus(''), 1600)
    }
  }, [errorReportWorkflow, formError, formErrorTroubleshootingHints, generationMode])
  const activeWorkflowBrowserMode = generationMode === 'yolo' ? 'create' : 'generate'
  const visibleWorkflowManifests = useMemo(() => {
    // Curated manifests plus registered imports (catalog templates and
    // MCP/community workflows, badge "Imported"). The ComfyUI templates route
    // stays a launcher into the embedded ComfyUI tab.
    const curated = GENERATE_WORKFLOW_CATALOG.filter((workflow) => (
      !workflow.hidden
        && workflow.mode === activeWorkflowBrowserMode
        && (activeWorkflowBrowserMode === 'create'
          ? workflow.route === 'local'
          : workflowRoute === 'featured'
            ? (workflow.route === 'local' || workflow.route === 'cloud')
            : workflow.route === workflowRoute)
    ))
    if (activeWorkflowBrowserMode !== 'generate') return curated
    const imported = getImportedManifests().filter((manifest) => (
      !manifest.hidden
        && manifest.mode === 'generate'
        && (workflowRoute === 'featured'
          ? (manifest.route === 'local' || manifest.route === 'cloud')
          : manifest.route === workflowRoute)
    ))
    return [...curated, ...imported]
    // eslint-disable-next-line react-hooks/exhaustive-deps -- importedWorkflowsVersion invalidates the registry lookup
  }, [activeWorkflowBrowserMode, workflowRoute, importedWorkflowsVersion])
  const selectedWorkflowManifest = useMemo(() => (
    GENERATE_WORKFLOW_CATALOG.find((workflow) => !workflow.hidden && workflow.id === selectedWorkflowManifestId)
      || getImportedManifestById(selectedWorkflowManifestId)
      || (() => {
        const manifest = getWorkflowManifestByWorkflowId(workflowId)
        return manifest?.hidden ? null : manifest
      })()
      || visibleWorkflowManifests[0]
      || null
  ), [selectedWorkflowManifestId, visibleWorkflowManifests, workflowId])

  useEffect(() => {
    const parameterFields = (selectedWorkflowManifest?.fields || [])
      .filter((field) => field?.templateParameter)
    if (parameterFields.length === 0) return

    setTemplateParameterValues((prev) => {
      let changed = false
      const next = { ...(prev || {}) }
      for (const field of parameterFields) {
        if (!field?.id || Object.prototype.hasOwnProperty.call(next, field.id)) continue
        if (typeof field.defaultValue === 'undefined') continue
        next[field.id] = field.defaultValue
        changed = true
      }
      return changed ? next : prev
    })
  }, [selectedWorkflowManifest])

  const assetInputSlots = useMemo(() => (
    (selectedWorkflowManifest?.fields || [])
      .filter((field) => (
        (field?.type === 'asset' || field?.type === 'assetSelect') &&
        field.id !== 'audioAsset'
      ))
      .map((field) => ({
        id: field.id || 'asset',
        label: field.label || (field.id === 'asset' ? 'Input asset' : field.id),
        assetType: field.assetType || selectedWorkflowManifest?.inputAssetType || 'image',
        isPrimary: field.type === 'asset' || field.id === 'asset',
      }))
  ), [selectedWorkflowManifest])
  const activeAssetSlot = useMemo(() => (
    assetInputSlots.find((slot) => slot.id === activeAssetSlotId) || assetInputSlots[0] || null
  ), [activeAssetSlotId, assetInputSlots])
  const primaryAssetSlot = useMemo(() => (
    assetInputSlots.find((slot) => slot.isPrimary) || null
  ), [assetInputSlots])
  const videoDurationPresets = useMemo(
    () => getVideoDurationPresets(workflowId),
    [workflowId]
  )

  useEffect(() => {
    if (assetInputSlots.length === 0) return
    if (assetInputSlots.some((slot) => slot.id === activeAssetSlotId)) return
    setActiveAssetSlotId(assetInputSlots[0].id)
  }, [activeAssetSlotId, assetInputSlots])

  const currentCategoryWorkflowGroups = useMemo(() => {
    const groups = {
      local: [],
      cloud: [],
    }

    currentCategoryWorkflows.forEach((workflow) => {
      const runtime = getWorkflowHardwareInfo(workflow.id)?.runtime === 'cloud' ? 'cloud' : 'local'
      groups[runtime].push(workflow)
    })

    return ['local', 'cloud']
      .map((groupId) => {
        const workflows = groups[groupId]
        if (workflows.length === 0) return null
        return {
          ...WORKFLOW_RUNTIME_GROUPS[groupId],
          workflows,
        }
      })
      .filter(Boolean)
  }, [currentCategoryWorkflows])

  // When category changes, pick default workflow
  useEffect(() => {
    if (frameForAI?.source === 'mcp' && workflowNormalizationFrame.current !== frameForAI) {
      workflowNormalizationFrame.current = frameForAI
      return
    }
    // Imported template ids live outside the static category lists — don't
    // stomp them back to a builtin default.
    if (isImportedWorkflowId(workflowId)) return
    if (currentCategoryWorkflows.length > 0 && !currentCategoryWorkflows.find((workflow) => workflow.id === workflowId)) {
      setWorkflowId(currentCategoryWorkflows[0].id)
    }
  }, [currentCategoryWorkflows, frameForAI, workflowId])

  const handleWorkflowManifestSelect = useCallback((manifest) => {
    if (!manifest) return

    setSelectedWorkflowManifestId(manifest.id)
    setWorkflowRoute(manifest.route === 'local' || manifest.route === 'cloud' ? 'featured' : (manifest.route || 'featured'))
    setFormError(null)
    setWorkflowDetailOpen(true)

    if (manifest.mode === 'create') {
      setGenerationMode('yolo')
      const createTitle = String(manifest.title || '').toLowerCase()
      setYoloCreationType(
        manifest.id === 'short-film-easy-mode' || createTitle.includes('short')
          ? 'short-film'
          : createTitle.includes('music')
            ? 'music'
            : 'ad'
      )
      if (manifest.id === 'product-ad-easy-mode' || manifest.id === 'business-ad-creator' || manifest.id === 'ugc-ad-creator') {
        setYoloAdStoryboardSource('cloud')
        setYoloAdStoryboardTier('quality')
        setYoloAdVideoSource('local')
        setYoloAdVideoTier('quality')
        setYoloAdLocalVideoWorkflowId('ltx23-i2v')
        setYoloAnglesPerShot(1)
        setYoloTakesPerAngle(1)
        setYoloVideoFps(24)
        setResolution({ width: 720, height: 1280 })
        setImageResolution({ width: 720, height: 1280 })
      }
      return
    }

    setGenerationMode('single')
    // Imported templates are not queueable until their field bindings land,
    // but selecting one must still drive the dependency check so Set up works.
    if (!manifest.workflowId || (!manifest.runnable && !manifest.imported)) {
      setFormError('This workflow is in the catalog as a preview. Add its workflow graph and bindings before queueing it.')
      return
    }

    const nextCategory = manifest.outputType === 'audio'
      ? 'audio'
      : manifest.outputType === 'image'
        ? 'image'
        : 'video'
    setCategory(nextCategory)
    setWorkflowId(manifest.workflowId)
  }, [])

  const handleWorkflowRouteChange = useCallback((nextRoute) => {
    setWorkflowRoute(nextRoute)
    setWorkflowDetailOpen(false)
    setSelectedComfyTemplate(null)
  }, [])


  useEffect(() => {
    // The first mount's other effects still close over pre-staging form values.
    // Let the durable handoff render once before normalizing those values.
    if (frameForAI?.source === 'mcp' && durationNormalizationFrame.current !== frameForAI) {
      durationNormalizationFrame.current = frameForAI
      return
    }
    if (generationMode !== 'single' || category !== 'video' || videoDurationPresets.length === 0) return
    // LTX supports explicit durations outside these convenient preset buttons.
    // In particular, never turn an approved 3-second request into 5 seconds.
    if (supportsExplicitGenerationDuration(workflowId)) return
    if (videoDurationPresets.includes(Number(duration))) return

    setDuration(videoDurationPresets.reduce((closest, candidate) => (
      Math.abs(candidate - duration) < Math.abs(closest - duration) ? candidate : closest
    ), videoDurationPresets[0]))
  }, [category, duration, frameForAI, generationMode, videoDurationPresets, workflowId])

  useEffect(() => {
    if (frameForAI?.source === 'mcp' && resolutionNormalizationFrame.current !== frameForAI) {
      resolutionNormalizationFrame.current = frameForAI
      return
    }
    if (generationMode !== 'single' || category !== 'video' || ['ltx23-i2v', 'ltx23-ia2v', 'ltx23-t2v'].includes(workflowId)) return
    if (resolution.width === 3840 && resolution.height === 2160) {
      setResolution({ width: 1920, height: 1080 })
    } else if (resolution.width === 2160 && resolution.height === 3840) {
      setResolution({ width: 1080, height: 1920 })
    }
  }, [category, frameForAI, generationMode, resolution.height, resolution.width, workflowId])

  useEffect(() => {
    setFormError(null)
  }, [generationMode, yoloCreationType])

  useEffect(() => {
    if (generationMode !== 'yolo') return
    setDirectorSubTab((prev) => (prev === 'setup' ? prev : 'setup'))
  }, [generationMode, yoloCreationType])

  useEffect(() => {
    setOpenWorkflowHint('')
  }, [workflowId, generationMode, category])

  useEffect(() => {
    const manifest = getWorkflowManifestByWorkflowId(workflowId)
    if (!manifest) return
    setSelectedWorkflowManifestId(manifest.id)
    setWorkflowRoute(manifest.route === 'local' || manifest.route === 'cloud' ? 'featured' : (manifest.route || 'featured'))
  }, [workflowId])

  const runWorkflowDependencyCheck = useCallback(async () => {
    const requestVersion = dependencyCheckVersionRef.current + 1
    dependencyCheckVersionRef.current = requestVersion

    if (generationMode !== 'single' || !workflowId) {
      setDependencyCheck({
        status: 'idle',
        hasPack: false,
        hasBlockingIssues: false,
        missingNodes: [],
        missingModels: [],
        unresolvedModels: [],
        missingAuth: false,
        error: '',
        pack: null,
        checkedAt: Date.now(),
        workflowId: workflowId || '',
      })
      return null
    }

    if (!isConnected) {
      setDependencyCheck((prev) => ({
        ...prev,
        status: 'offline',
        error: '',
        checkedAt: Date.now(),
        workflowId,
      }))
      return null
    }

    setDependencyCheck((prev) => ({
      ...prev,
      status: 'checking',
      error: '',
      checkedAt: Date.now(),
      workflowId,
    }))

    const result = await checkWorkflowDependencies(workflowId)
    if (dependencyCheckVersionRef.current !== requestVersion) return null
    setDependencyCheck(result)
    return result
  }, [generationMode, workflowId, isConnected])

  useEffect(() => {
    void runWorkflowDependencyCheck()
  }, [runWorkflowDependencyCheck])

  useEffect(() => {
    const handler = () => { void runWorkflowDependencyCheck() }
    window.addEventListener(COMFY_PARTNER_KEY_CHANGED_EVENT, handler)
    return () => window.removeEventListener(COMFY_PARTNER_KEY_CHANGED_EVENT, handler)
  }, [runWorkflowDependencyCheck])

  const workflowSetupFlow = useWorkflowSetupFlow({
    dependencyCheck,
    isConnected,
    recheck: runWorkflowDependencyCheck,
  })

  useEffect(() => {
    void loadImportedWorkflowsFromDisk()
  }, [])

  useEffect(() => {
    const handler = () => setImportedWorkflowsVersion((version) => version + 1)
    window.addEventListener(IMPORTED_WORKFLOWS_CHANGED_EVENT, handler)
    return () => window.removeEventListener(IMPORTED_WORKFLOWS_CHANGED_EVENT, handler)
  }, [])


  const validateDependenciesForQueue = useCallback(async (workflowIds, queueLabel) => {
    const normalizedIds = Array.from(new Set(
      (Array.isArray(workflowIds) ? workflowIds : [])
        .map((workflow) => String(workflow || '').trim())
        .filter(Boolean)
    ))
    if (normalizedIds.length === 0) return true

    setYoloDependencyCheckInProgress(true)
    try {
      const results = await Promise.all(normalizedIds.map((workflow) => checkWorkflowDependencies(workflow)))
      setYoloDependencyPanel({
        status: getDependencyAggregateStatus(results),
        byWorkflow: buildDependencyResultMap(results),
        checkedAt: Date.now(),
        error: '',
      })

      const blocked = results.filter((result) => result?.hasPack && result?.hasBlockingIssues)
      if (blocked.length > 0) {
        const summary = blocked.map(summarizeBlockingDependency).join('; ')
        setFormError(`Cannot queue ${queueLabel}. Missing dependencies: ${summary}.`)
        addComfyLog('error', `Blocked ${queueLabel}: ${summary}`)
        return false
      }

      const failures = results.filter((result) => result?.status === 'error')
      if (failures.length > 0) {
        addComfyLog(
          'error',
          `${queueLabel}: dependency check unavailable for ${failures.length} workflow${failures.length === 1 ? '' : 's'}. Queueing continues.`
        )
      }
      return true
    } catch (error) {
      setYoloDependencyPanel((prev) => ({
        ...prev,
        status: 'error',
        checkedAt: Date.now(),
        error: error instanceof Error ? error.message : String(error || 'Dependency check failed'),
      }))
      addComfyLog('error', `${queueLabel}: dependency check failed. Queueing continues.`)
      return true
    } finally {
      setYoloDependencyCheckInProgress(false)
    }
  }, [addComfyLog])

  const handleCopyDependencyReport = useCallback(async () => {
    const text = buildMissingDependencyClipboardText(dependencyCheck)
    try {
      await copyTextToClipboard(text)
      addComfyLog('info', 'Dependency report copied to clipboard.')
    } catch (_) {
      setFormError('Could not copy dependency report. Copy manually from the checklist.')
    }
  }, [addComfyLog, dependencyCheck])

  const handleOpenCurrentWorkflowInComfyUi = useCallback(async () => {
    if (generationMode !== 'single') return

    const result = await openBundledWorkflowInComfyUi(workflowId)
    if (result.success) {
      setOpenWorkflowHint(result.hint || 'Loaded workflow in the embedded ComfyUI tab.')
      setFormError(null)
      addComfyLog('info', `Loaded ${getWorkflowDisplayLabel(workflowId)} into the embedded ComfyUI tab.`)
      return
    }

    setFormError(result.error || 'Could not open workflow in ComfyUI.')
    setOpenWorkflowHint('')
  }, [addComfyLog, generationMode, workflowId])

  const dependencyCheckInProgress = generationMode === 'single' && dependencyCheck.status === 'checking'
  const hasBlockingDependencies = generationMode === 'single' && dependencyCheck.hasBlockingIssues
  const baseGenerateDisabled = (
    (!isConnected && !allowQueueWhileWaiting)
    || (generationMode === 'single' && selectedWorkflowManifest && !selectedWorkflowManifest.runnable)
    || (generationMode === 'single' && (dependencyCheckInProgress || hasBlockingDependencies))
    || (generationMode === 'yolo' && yoloDependencyCheckInProgress)
  )

  // Build full prompt with tags
  const fullPrompt = useMemo(() => {
    const tagStr = selectedTags.length > 0 ? selectedTags.join(', ') + '. ' : ''
    return tagStr + prompt
  }, [prompt, selectedTags])
  const conditioningAudio = useMemo(() => selectedWorkflowManifest?.requiresAudio
    ? describeConditioningAudio({ workflowId, asset: selectedAudioAsset, duration, frame: frameForAI }) : null,
  [workflowId, selectedAudioAsset, duration, frameForAI, selectedWorkflowManifest?.requiresAudio])

  // Frame count helper
  const getFrameCount = () => Math.round(duration * fps) + 1

  const isYoloMusicMode = generationMode === 'yolo' && yoloCreationType === 'music'
  const isYoloShortFilmMode = generationMode === 'yolo' && yoloCreationType === 'short-film'
  const yoloModeKey = isYoloMusicMode ? 'music' : isYoloShortFilmMode ? 'short-film' : 'ad'
  const yoloModeLabel = isYoloMusicMode ? 'Music Video' : isYoloShortFilmMode ? 'Short Film' : 'Ad'
  const isAdEasyMode = generationMode === 'yolo'
    && yoloCreationType === 'ad'
    && selectedWorkflowManifest?.id === 'product-ad-easy-mode'
  const isBusinessAdCreator = generationMode === 'yolo'
    && yoloCreationType === 'ad'
    && selectedWorkflowManifest?.id === 'business-ad-creator'
  const isUgcAdCreator = generationMode === 'yolo'
    && yoloCreationType === 'ad'
    && selectedWorkflowManifest?.id === 'ugc-ad-creator'
  const ActiveAdEasyComponent = isUgcAdCreator ? UGCAdCreator : isBusinessAdCreator ? BusinessAdCreator : AdEasyMode
  // Active-target plan for music mode: null id → master, otherwise the alt
  // slot's own plan[]. Defined inline here (instead of reusing the richer
  // yoloMusicActiveAltScript memo below) to avoid a declaration-order
  // dependency — this block runs before that memo is defined.
  const yoloMusicActiveTargetPlan = useMemo(() => {
    if (!yoloMusicActiveScriptId) return yoloMusicPlan
    const slot = yoloMusicAltScripts.find((entry) => entry.id === yoloMusicActiveScriptId)
    return Array.isArray(slot?.plan) ? slot.plan : []
  }, [yoloMusicActiveScriptId, yoloMusicAltScripts, yoloMusicPlan])
  const yoloActivePlan = isYoloMusicMode ? yoloMusicActiveTargetPlan : yoloPlan
  const yoloCanEditScenes = yoloActivePlan.length > 0
  // Music-mode plan setter: dispatches writes to master state or the active
  // alt slot's plan[]. Supports both "new value" and "(prev) => next" forms so
  // it's a drop-in replacement for the raw React setter used by updateYoloShot.
  const setYoloActiveMusicPlan = useCallback((planOrUpdater) => {
    if (!yoloMusicActiveScriptId) {
      setYoloMusicPlan(planOrUpdater)
      return
    }
    const targetId = yoloMusicActiveScriptId
    setYoloMusicAltScripts((prev) => prev.map((entry) => {
      if (entry.id !== targetId) return entry
      const nextPlan = typeof planOrUpdater === 'function'
        ? planOrUpdater(Array.isArray(entry.plan) ? entry.plan : [])
        : planOrUpdater
      return { ...entry, plan: Array.isArray(nextPlan) ? nextPlan : [] }
    }))
  }, [yoloMusicActiveScriptId])
  const setYoloActivePlan = isYoloMusicMode ? setYoloActiveMusicPlan : setYoloPlan
  const yoloActiveTargetDuration = isYoloMusicMode ? yoloMusicTargetDuration : yoloTargetDuration
  // Music-video mode flattens to exactly one shot per scene, one angle, one take.
  // Per-shot length is driven by the `Length:` field inside the director script
  // (parsed per-shot) instead of multiplication across angle/take dimensions.
  // These `yoloActive*` forks are only read by the Ad-style UI which is hidden
  // in music mode, but we still surface sane values so any shared progress/
  // summary code that reads them does not explode on nulls.
  const yoloActiveShotsPerScene = isYoloMusicMode ? 1 : yoloShotsPerScene
  const yoloActiveAnglesPerShot = isYoloMusicMode ? 1 : yoloAnglesPerShot
  const yoloActiveTakesPerAngle = isYoloMusicMode ? 1 : yoloTakesPerAngle
  const yoloActiveStyleNotes = isYoloMusicMode ? yoloMusicStyleNotes : yoloStyleNotes
  const yoloAdProductAsset = useMemo(
    () => assets.find((asset) => asset?.id === yoloAdProductAssetId && asset?.type === 'image') || null,
    [assets, yoloAdProductAssetId]
  )
  const yoloAdModelAsset = useMemo(
    () => assets.find((asset) => asset?.id === yoloAdModelAssetId && asset?.type === 'image') || null,
    [assets, yoloAdModelAssetId]
  )
  const yoloAdVoiceoverAsset = useMemo(
    () => assets.find((asset) => asset?.id === yoloAdVoiceoverAssetId && asset?.type === 'audio') || null,
    [assets, yoloAdVoiceoverAssetId]
  )
  const yoloSelectedAdFormatPreset = useMemo(
    () => YOLO_AD_FORMAT_PRESETS.find((preset) => preset.id === yoloAdFormatPreset) || YOLO_AD_FORMAT_PRESETS[0],
    [yoloAdFormatPreset]
  )
  const yoloSelectedAdPlatformPreset = useMemo(
    () => YOLO_AD_PLATFORM_PRESETS.find((preset) => preset.id === yoloAdPlatformPreset) || YOLO_AD_PLATFORM_PRESETS[0],
    [yoloAdPlatformPreset]
  )
  const yoloAdHasReferenceAnchors = Boolean(yoloAdProductAsset || yoloAdModelAsset)
  // Music-video artist reference (legacy single-artist field). Auto-migrated
  // into the cast on first render — see the effect just below.
  const yoloMusicArtistAsset = useMemo(
    () => assets.find((asset) => asset?.id === yoloMusicArtistAssetId && asset?.type === 'image') || null,
    [assets, yoloMusicArtistAssetId]
  )
  // Audio asset for the currently-selected song. Used by the planner to
  // bound the coverage report against the real song length (Phase 8) and
  // by the LLM-prompt builder to mention duration in the brief.
  const yoloMusicAudioAssets = useMemo(
    () => assets.filter((asset) => asset?.type === 'audio'),
    [assets]
  )
  const yoloMusicAudioAsset = useMemo(
    () => yoloMusicAudioAssets.find((asset) => asset?.id === yoloMusicAudioAssetId) || null,
    [yoloMusicAudioAssets, yoloMusicAudioAssetId]
  )
  const yoloMusicSongDurationSeconds = useMemo(() => {
    const d = Number(yoloMusicAudioAsset?.duration)
    if (Number.isFinite(d) && d > 0) return d
    const settingsD = Number(yoloMusicAudioAsset?.settings?.duration)
    return Number.isFinite(settingsD) && settingsD > 0 ? settingsD : 0
  }, [yoloMusicAudioAsset])
  const yoloMusicBriefStyleNotes = useMemo(() => {
    const manual = String(yoloMusicStyleNotes || '').trim()
    if (manual) return manual
    const assetStyle = String(
      yoloMusicAudioAsset?.settings?.musicTags
      || yoloMusicAudioAsset?.musicTags
      || yoloMusicAudioAsset?.prompt
      || ''
    ).trim()
    const currentTags = String(musicTags || '').trim()
    const inferred = assetStyle || currentTags
    return inferred ? `Song style / genre tags: ${inferred}` : ''
  }, [musicTags, yoloMusicAudioAsset, yoloMusicStyleNotes])
  // Single-source-of-truth parse of the user-pasted Lyrics field. The field
  // auto-detects whether the paste is plain text, SRT, or LRC. When the
  // format is 'srt' or 'lrc', we consider the lyrics "timed" and the
  // planner uses the per-line timings; when the format is 'unknown' or
  // 'empty' we treat the paste as plain lyrics and fall through to the
  // legacy tagged/linear-estimate resolver.
  const yoloMusicParsedLyrics = useMemo(() => {
    const format = detectTimedLyricsFormat(yoloMusicLyrics)
    if (format === 'srt' || format === 'lrc') {
      return { ...parseTimedLyrics(yoloMusicLyrics), isTimed: true }
    }
    return { format, lines: [], error: null, isTimed: false }
  }, [yoloMusicLyrics])
  const yoloMusicProvidedLyricsLines = useMemo(
    () => getPlainMusicLyricLines(yoloMusicProvidedLyrics),
    [yoloMusicProvidedLyrics]
  )
  const handleImportYoloMusicAudio = useCallback(async (droppedFile = null) => {
    if (yoloMusicAudioImporting) return
    if (!currentProjectHandle) {
      setFormError('Open or create a project first so Velorn can import the song file.')
      addComfyLog('error', 'Song audio import requires an open project folder.')
      return
    }

    // A file dropped on the song screen skips the picker. Button clicks pass
    // an event here, which is not a File and falls through to the picker.
    let selectedFile = typeof File !== 'undefined' && droppedFile instanceof File ? droppedFile : null
    try {
      if (selectedFile) {
        // already chosen
      } else if (isElectron() && window.electronAPI?.selectFile) {
        selectedFile = await window.electronAPI.selectFile({
          title: 'Select song audio',
          filters: [
            { name: 'Audio Files', extensions: ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus'] },
            { name: 'All Files', extensions: ['*'] },
          ],
        })
      } else {
        selectedFile = await new Promise((resolve) => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = 'audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus'
          input.onchange = () => resolve(input.files?.[0] || null)
          input.click()
        })
      }
    } catch (error) {
      const message = error?.message || 'Unknown file picker error'
      setFormError(`Could not open song audio picker: ${message}`)
      addComfyLog('error', `Could not open song audio picker: ${message}`)
      return
    }
    if (!selectedFile) return

    setFormError(null)
    setYoloMusicAudioImporting(true)

    try {
      const assetInfo = await importAsset(currentProjectHandle, selectedFile, 'audio')
      const sessionUrl = typeof selectedFile !== 'string' ? URL.createObjectURL(selectedFile) : null
      const newAsset = addAsset({
        ...assetInfo,
        type: 'audio',
        url: sessionUrl || assetInfo.url,
        settings: {
          ...(assetInfo.settings || {}),
          duration: assetInfo.duration,
        },
      })
      setYoloMusicAudioAssetId(newAsset.id)
      await saveProject?.()
      addComfyLog('status', `Imported song audio: ${newAsset.name || 'audio file'}`)
    } catch (error) {
      const message = error?.message || 'Unknown import error'
      setFormError(`Could not import song audio: ${message}`)
      addComfyLog('error', `Could not import song audio: ${message}`)
    } finally {
      setYoloMusicAudioImporting(false)
    }
  }, [
    addAsset,
    addComfyLog,
    currentProjectHandle,
    saveProject,
    yoloMusicAudioImporting,
  ])
  // `{ addToCast: false }` only brings the picture into the project and hands
  // it back, for the add-to-cast pop-up, which names the cast member itself.
  const handleImportYoloMusicCastImage = useCallback(async (options = {}) => {
    const addToCast = options?.addToCast !== false
    if (yoloMusicCastImageImporting) return null
    if (!currentProjectHandle) {
      setFormError('Open or create a project first so Velorn can import the reference image.')
      addComfyLog('error', 'Cast reference import requires an open project folder.')
      return null
    }

    let selectedFile = null
    try {
      if (isElectron() && window.electronAPI?.selectFile) {
        selectedFile = await window.electronAPI.selectFile({
          title: 'Select cast reference image',
          filters: [
            { name: 'Image Files', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tif', 'tiff'] },
            { name: 'All Files', extensions: ['*'] },
          ],
        })
      } else {
        selectedFile = await new Promise((resolve) => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = 'image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.tif,.tiff'
          input.onchange = () => resolve(input.files?.[0] || null)
          input.click()
        })
      }
    } catch (error) {
      const message = error?.message || 'Unknown file picker error'
      setFormError(`Could not open reference image picker: ${message}`)
      addComfyLog('error', `Could not open reference image picker: ${message}`)
      return null
    }
    if (!selectedFile) return null
    if (typeof selectedFile !== 'string' && selectedFile.type && !String(selectedFile.type).startsWith('image/')) {
      const message = 'Only image files can be used as cast references.'
      setFormError(message)
      addComfyLog('error', message)
      return null
    }

    setFormError(null)
    setYoloMusicCastImageImporting(true)

    try {
      const assetInfo = await importAsset(currentProjectHandle, selectedFile, 'images')
      const sessionUrl = typeof selectedFile !== 'string'
        ? URL.createObjectURL(selectedFile)
        : assetInfo.path
          ? await getProjectFileUrl(currentProjectHandle, assetInfo.path)
          : null
      const newAsset = addAsset({
        ...assetInfo,
        type: 'image',
        url: sessionUrl || assetInfo.url || '',
        isImported: true,
        settings: {
          ...(assetInfo.settings || {}),
          width: assetInfo.width,
          height: assetInfo.height,
        },
      })
      if (!newAsset) throw new Error('Could not register imported image.')

      const rawName = String(newAsset.name || assetInfo.name || 'Cast reference')
      const displayName = rawName.replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[_-]+/g, ' ').trim() || 'Cast reference'
      const slug = normalizeCastSlug(displayName) || `person_${Date.now()}`
      if (addToCast) setYoloMusicCast((prev) => {
        const list = Array.isArray(prev) ? [...prev] : []
        list.push({
          id: `cast-${Date.now()}-${list.length}`,
          slug,
          label: displayName,
          assetId: newAsset.id,
          role: list.length === 0 ? 'lead' : 'co_lead',
          notes: '',
        })
        return list
      })
      await saveProject?.()
      addComfyLog('status', `Imported cast reference image: ${newAsset.name || displayName}`)
      return newAsset
    } catch (error) {
      const message = error?.message || 'Unknown import error'
      setFormError(`Could not import cast reference image: ${message}`)
      addComfyLog('error', `Could not import cast reference image: ${message}`)
      return null
    } finally {
      setYoloMusicCastImageImporting(false)
    }
  }, [
    addAsset,
    addComfyLog,
    currentProjectHandle,
    saveProject,
    yoloMusicCastImageImporting,
  ])
  const createYoloMusicCustomKeyframeStarter = useCallback(async () => {
    const starter = {
      '1': {
        class_type: 'LoadImage',
        inputs: {
          image: '',
        },
        _meta: {
          title: 'VELORN_INPUT_IMAGE',
        },
      },
      '2': {
        class_type: 'PrimitiveStringMultiline',
        inputs: {
          value: 'Velorn will inject the shot keyframe prompt here.',
        },
        _meta: {
          title: 'VELORN_PROMPT',
        },
      },
      '3': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 0,
        },
        _meta: {
          title: 'VELORN_SEED',
        },
      },
      '4': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 1280,
        },
        _meta: {
          title: 'VELORN_WIDTH',
        },
      },
      '5': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 720,
        },
        _meta: {
          title: 'VELORN_HEIGHT',
        },
      },
      '6': {
        class_type: 'ImageScale',
        inputs: {
          image: ['1', 0],
          upscale_method: 'lanczos',
          width: ['4', 0],
          height: ['5', 0],
          crop: 'center',
        },
        _meta: {
          title: 'Velorn Output Resize',
        },
      },
      '7': {
        class_type: 'SaveImage',
        inputs: {
          images: ['6', 0],
          filename_prefix: 'image/custom_keyframe_starter',
        },
        _meta: {
          title: 'VELORN_OUTPUT_IMAGE',
        },
      },
      // The person and the place of a shot. Not wired to anything yet: the
      // builder connects them to their own model.
      '8': {
        class_type: 'LoadImage',
        inputs: { image: '' },
        _meta: { title: 'VELORN_REFERENCE_IMAGE_1' },
      },
      '9': {
        class_type: 'LoadImage',
        inputs: { image: '' },
        _meta: { title: 'VELORN_PLACE_IMAGE' },
      },
    }
    const validation = validateCustomKeyframeWorkflow(starter)
    return {
      name: 'Velorn custom keyframe starter',
      workflow: starter,
      jsonText: JSON.stringify(starter, null, 2),
      validation,
    }
  }, [])

  const createYoloAdCustomKeyframeStarter = useCallback(async () => {
    const starter = {
      '1': {
        class_type: 'LoadImage',
        inputs: {
          image: '',
        },
        _meta: {
          title: 'VELORN_INPUT_IMAGE',
        },
      },
      '2': {
        class_type: 'PrimitiveStringMultiline',
        inputs: {
          value: 'Velorn will inject the ad shot keyframe prompt here.',
        },
        _meta: {
          title: 'VELORN_PROMPT',
        },
      },
      '3': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 0,
        },
        _meta: {
          title: 'VELORN_SEED',
        },
      },
      '4': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 1280,
        },
        _meta: {
          title: 'VELORN_WIDTH',
        },
      },
      '5': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 720,
        },
        _meta: {
          title: 'VELORN_HEIGHT',
        },
      },
      '6': {
        class_type: 'ImageScale',
        inputs: {
          image: ['1', 0],
          upscale_method: 'lanczos',
          width: ['4', 0],
          height: ['5', 0],
          crop: 'center',
        },
        _meta: {
          title: 'Velorn Output Resize',
        },
      },
      '7': {
        class_type: 'SaveImage',
        inputs: {
          images: ['6', 0],
          filename_prefix: 'image/custom_ad_keyframe_starter',
        },
        _meta: {
          title: 'VELORN_OUTPUT_IMAGE',
        },
      },
    }
    const validation = validateCustomKeyframeWorkflow(starter, { requireInputImage: false })
    return {
      name: 'Velorn custom ad keyframe starter',
      workflow: starter,
      jsonText: JSON.stringify(starter, null, 2),
      validation,
    }
  }, [])

  const createYoloMusicCustomVideoStarter = useCallback(async () => {
    const starter = {
      '1': {
        class_type: 'LoadImage',
        inputs: {
          image: '',
        },
        _meta: {
          title: 'VELORN_INPUT_IMAGE',
        },
      },
      '2': {
        class_type: 'PrimitiveStringMultiline',
        inputs: {
          value: 'Velorn will inject the shot video prompt here.',
        },
        _meta: {
          title: 'VELORN_PROMPT',
        },
      },
      '3': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 0,
        },
        _meta: {
          title: 'VELORN_SEED',
        },
      },
      '4': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 1280,
        },
        _meta: {
          title: 'VELORN_WIDTH',
        },
      },
      '5': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 720,
        },
        _meta: {
          title: 'VELORN_HEIGHT',
        },
      },
      '6': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 24,
        },
        _meta: {
          title: 'VELORN_FPS',
        },
      },
      '7': {
        class_type: 'PrimitiveFloat',
        inputs: {
          value: 5,
        },
        _meta: {
          title: 'VELORN_DURATION',
        },
      },
      '8': {
        class_type: 'LoadAudio',
        inputs: {
          audio: '',
        },
        _meta: {
          title: 'VELORN_AUDIO',
        },
      },
      '9': {
        class_type: 'ImageScale',
        inputs: {
          image: ['1', 0],
          upscale_method: 'lanczos',
          width: ['4', 0],
          height: ['5', 0],
          crop: 'center',
        },
        _meta: {
          title: 'Velorn Output Resize',
        },
      },
      '10': {
        class_type: 'SaveVideo',
        inputs: {
          images: ['9', 0],
          filename_prefix: 'video/custom_video_starter',
        },
        _meta: {
          title: 'VELORN_OUTPUT_VIDEO',
        },
      },
    }
    const validation = validateCustomVideoWorkflow(starter)
    return {
      name: 'Velorn custom video starter',
      workflow: starter,
      jsonText: JSON.stringify(starter, null, 2),
      validation,
    }
  }, [])

  const selectGenerateCustomWorkflow = useCallback((kind = 'image') => {
    const isVideo = kind === 'video'
    const nextWorkflowId = isVideo ? CUSTOM_GENERATE_VIDEO_WORKFLOW_ID : CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
    const manifest = getWorkflowManifestByWorkflowId(nextWorkflowId)
    setGenerationMode('single')
    setWorkflowRoute('custom')
    setCategory(isVideo ? 'video' : 'image')
    setWorkflowId(nextWorkflowId)
    setSelectedWorkflowManifestId(manifest?.id || nextWorkflowId)
  }, [])

  const readCustomWorkflowJsonFromUser = useCallback(async (title = 'Select custom ComfyUI workflow JSON') => {
    const readBrowserFile = () => new Promise((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'application/json,.json'
      input.onchange = async () => {
        const file = input.files?.[0] || null
        if (!file) {
          resolve(null)
          return
        }
        const text = await file.text()
        resolve({ name: file.name, text })
      }
      input.click()
    })

    if (isElectron() && window.electronAPI?.selectFile && window.electronAPI?.readFile) {
      const filePath = await window.electronAPI.selectFile({
        title,
        filters: [
          { name: 'ComfyUI Workflow JSON', extensions: ['json'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      })
      if (!filePath) return null
      const readResult = await window.electronAPI.readFile(filePath, { encoding: 'utf8' })
      if (!readResult?.success) throw new Error(readResult?.error || 'Could not read workflow JSON')
      return {
        name: String(filePath).split(/[\\/]/).pop() || 'Custom workflow',
        text: readResult.data,
      }
    }

    return readBrowserFile()
  }, [])

  const createGenerateCustomImageStarter = useCallback(async () => {
    const starter = {
      '1': {
        class_type: 'SaveImage',
        inputs: {
          filename_prefix: 'image/custom_generate_starter',
        },
        _meta: {
          title: 'VELORN_OUTPUT_IMAGE',
        },
      },
    }
    const validation = validateCustomKeyframeWorkflow(starter, {
      requireInputImage: false,
      requirePrompt: false,
      validateOptionalEndpoints: false,
    })
    return {
      name: 'Velorn custom image starter',
      workflow: starter,
      jsonText: JSON.stringify(starter, null, 2),
      validation,
    }
  }, [])

  const createGenerateCustomVideoStarter = useCallback(async () => {
    const starter = {
      '1': {
        class_type: 'LoadImage',
        inputs: {
          image: '',
        },
        _meta: {
          title: 'VELORN_INPUT_IMAGE',
        },
      },
      '2': {
        class_type: 'PrimitiveStringMultiline',
        inputs: {
          value: 'Velorn will inject the video prompt here.',
        },
        _meta: {
          title: 'VELORN_PROMPT',
        },
      },
      '3': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 0,
        },
        _meta: {
          title: 'VELORN_SEED',
        },
      },
      '4': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 1280,
        },
        _meta: {
          title: 'VELORN_WIDTH',
        },
      },
      '5': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 720,
        },
        _meta: {
          title: 'VELORN_HEIGHT',
        },
      },
      '6': {
        class_type: 'PrimitiveInt',
        inputs: {
          value: 24,
        },
        _meta: {
          title: 'VELORN_FPS',
        },
      },
      '7': {
        class_type: 'PrimitiveFloat',
        inputs: {
          value: 5,
        },
        _meta: {
          title: 'VELORN_DURATION',
        },
      },
      '8': {
        class_type: 'LoadAudio',
        inputs: {
          audio: '',
        },
        _meta: {
          title: 'VELORN_AUDIO',
        },
      },
      '9': {
        class_type: 'ImageScale',
        inputs: {
          image: ['1', 0],
          upscale_method: 'lanczos',
          width: ['4', 0],
          height: ['5', 0],
          crop: 'center',
        },
        _meta: {
          title: 'Velorn Output Resize',
        },
      },
      '10': {
        class_type: 'SaveVideo',
        inputs: {
          images: ['9', 0],
          filename_prefix: 'video/custom_generate_starter',
        },
        _meta: {
          title: 'VELORN_OUTPUT_VIDEO',
        },
      },
    }
    const validation = validateCustomVideoWorkflow(starter, { requireInputImage: false })
    return {
      name: 'Velorn custom video starter',
      workflow: starter,
      jsonText: JSON.stringify(starter, null, 2),
      validation,
    }
  }, [])

  const handleImportCustomGenerateWorkflow = useCallback(async (kind = 'image') => {
    const isVideo = kind === 'video'
    setCustomWorkflowBridgeTarget(isVideo ? 'generate-video' : 'generate-image')
    try {
      const selected = await readCustomWorkflowJsonFromUser(`Select custom ComfyUI ${isVideo ? 'video' : 'image'} workflow JSON`)
      if (!selected) return

      const workflow = JSON.parse(selected.text)
      const validation = isVideo
        ? validateCustomVideoWorkflow(workflow, { requireInputImage: false })
        : validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      const nextState = {
        name: selected.name || 'Custom workflow',
        jsonText: JSON.stringify(workflow, null, 2),
        updatedAt: Date.now(),
      }
      if (isVideo) {
        setCustomGenerateVideoWorkflow(nextState)
      } else {
        setCustomGenerateImageWorkflow(nextState)
      }
      selectGenerateCustomWorkflow(kind)
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded custom ${isVideo ? 'video' : 'image'} workflow: ${selected.name || 'Custom workflow'}`
        : `Custom ${isVideo ? 'video' : 'image'} workflow loaded but is not ready: ${validation.message}`)
    } catch (error) {
      const message = error?.message || `Could not import custom ${isVideo ? 'video' : 'image'} workflow`
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [addComfyLog, readCustomWorkflowJsonFromUser, selectGenerateCustomWorkflow])

  const handleOpenCustomGenerateWorkflowInComfyUi = useCallback(async (kind = 'image') => {
    const isVideo = kind === 'video'
    try {
      setCustomWorkflowBridgeTarget(isVideo ? 'generate-video' : 'generate-image')
      selectGenerateCustomWorkflow(kind)
      const loaded = isVideo ? customGenerateVideoWorkflow : customGenerateImageWorkflow
      const hasLoadedWorkflow = Boolean(String(loaded?.jsonText || '').trim())
      let workflow = null
      let label = ''
      let starterLoaded = false

      if (hasLoadedWorkflow) {
        workflow = JSON.parse(loaded.jsonText || '')
        label = loaded.name || `Custom ${isVideo ? 'video' : 'image'} workflow`
      } else {
        const starter = isVideo
          ? await createGenerateCustomVideoStarter()
          : await createGenerateCustomImageStarter()
        workflow = starter.workflow
        label = starter.name
        starterLoaded = true
        const nextState = {
          name: starter.name,
          jsonText: starter.jsonText,
          updatedAt: Date.now(),
        }
        if (isVideo) {
          setCustomGenerateVideoWorkflow(nextState)
        } else {
          setCustomGenerateImageWorkflow(nextState)
        }
      }

      const validation = isVideo
        ? validateCustomVideoWorkflow(workflow, { requireInputImage: false })
        : validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      if (!validation.ok) {
        setFormError(validation.message)
        addComfyLog('warning', `Custom ${isVideo ? 'video' : 'image'} workflow is not ready: ${validation.message}`)
        return
      }

      const result = await openApiWorkflowInComfyUi(workflow, { label })
      if (result.success) {
        setFormError(null)
        addComfyLog('info', result.hint || `${starterLoaded ? 'Loaded the starter and opened' : 'Opened'} ${label} in the embedded ComfyUI tab.`)
        return
      }

      setFormError(result.error || `Could not open custom ${isVideo ? 'video' : 'image'} workflow in ComfyUI.`)
      addComfyLog('error', result.error || `Could not open custom ${isVideo ? 'video' : 'image'} workflow in ComfyUI.`)
    } catch (error) {
      const message = error?.message || `Could not open custom ${isVideo ? 'video' : 'image'} workflow in ComfyUI.`
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [
    addComfyLog,
    createGenerateCustomImageStarter,
    createGenerateCustomVideoStarter,
    customGenerateImageWorkflow,
    customGenerateVideoWorkflow,
    selectGenerateCustomWorkflow,
  ])

  const handleClearCustomGenerateWorkflow = useCallback((kind = 'image') => {
    if (kind === 'video') {
      setCustomGenerateVideoWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    } else {
      setCustomGenerateImageWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    }
    setFormError(null)
    addComfyLog('status', `Cleared custom ${kind === 'video' ? 'video' : 'image'} workflow.`)
  }, [addComfyLog])

  const handleImportYoloAdCustomKeyframeWorkflow = useCallback(async () => {
    setCustomWorkflowBridgeTarget('ad-keyframe')
    try {
      const selected = await readCustomWorkflowJsonFromUser('Select custom ComfyUI ad keyframe workflow JSON')
      if (!selected) return

      const workflow = JSON.parse(selected.text)
      const validation = validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      setYoloAdCustomKeyframeWorkflow({
        name: selected.name || 'Custom ad keyframe workflow',
        jsonText: JSON.stringify(workflow, null, 2),
        updatedAt: Date.now(),
      })
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded custom ad keyframe workflow: ${selected.name || 'Custom workflow'}`
        : `Custom ad keyframe workflow loaded but is not ready: ${validation.message}`)
    } catch (error) {
      const message = error?.message || 'Could not import custom ad keyframe workflow'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [addComfyLog, readCustomWorkflowJsonFromUser])

  const handleOpenYoloAdCustomKeyframeWorkflowInComfyUi = useCallback(async () => {
    try {
      setCustomWorkflowBridgeTarget('ad-keyframe')
      const hasLoadedWorkflow = Boolean(String(yoloAdCustomKeyframeWorkflow?.jsonText || '').trim())
      let workflow = null
      let label = ''
      let starterLoaded = false

      if (hasLoadedWorkflow) {
        workflow = JSON.parse(yoloAdCustomKeyframeWorkflow.jsonText || '')
        label = yoloAdCustomKeyframeWorkflow.name || 'Custom ad keyframe workflow'
      } else {
        const starter = await createYoloAdCustomKeyframeStarter()
        workflow = starter.workflow
        label = starter.name
        starterLoaded = true
        setYoloAdCustomKeyframeWorkflow({
          name: starter.name,
          jsonText: starter.jsonText,
          updatedAt: Date.now(),
        })
      }

      const validation = validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      if (!validation.ok) {
        setFormError(validation.message)
        addComfyLog('warning', `Custom ad keyframe workflow is not ready: ${validation.message}`)
        return
      }

      const result = await openApiWorkflowInComfyUi(workflow, { label })
      if (result.success) {
        setFormError(null)
        addComfyLog('info', result.hint || `${starterLoaded ? 'Loaded the starter and opened' : 'Opened'} ${label} in the embedded ComfyUI tab.`)
        return
      }

      setFormError(result.error || 'Could not open custom ad keyframe workflow in ComfyUI.')
      addComfyLog('error', result.error || 'Could not open custom ad keyframe workflow in ComfyUI.')
    } catch (error) {
      const message = error?.message || 'Could not open custom ad keyframe workflow in ComfyUI.'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [
    addComfyLog,
    createYoloAdCustomKeyframeStarter,
    yoloAdCustomKeyframeWorkflow,
  ])

  const handleClearYoloAdCustomKeyframeWorkflow = useCallback(() => {
    setYoloAdCustomKeyframeWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    setFormError(null)
    addComfyLog('status', 'Cleared custom ad keyframe workflow.')
  }, [addComfyLog])

  const handleImportYoloMusicCustomKeyframeWorkflow = useCallback(async () => {
    setCustomWorkflowBridgeTarget('music-keyframe')
    const readBrowserFile = () => new Promise((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'application/json,.json'
      input.onchange = async () => {
        const file = input.files?.[0] || null
        if (!file) {
          resolve(null)
          return
        }
        const text = await file.text()
        resolve({ name: file.name, text })
      }
      input.click()
    })

    try {
      let selected = null
      if (isElectron() && window.electronAPI?.selectFile && window.electronAPI?.readFile) {
        const filePath = await window.electronAPI.selectFile({
          title: 'Select custom ComfyUI keyframe workflow JSON',
          filters: [
            { name: 'ComfyUI Workflow JSON', extensions: ['json'] },
            { name: 'All Files', extensions: ['*'] },
          ],
        })
        if (!filePath) return
        const readResult = await window.electronAPI.readFile(filePath, { encoding: 'utf8' })
        if (!readResult?.success) throw new Error(readResult?.error || 'Could not read workflow JSON')
        selected = {
          name: String(filePath).split(/[\\/]/).pop() || 'Custom workflow',
          text: readResult.data,
        }
      } else {
        selected = await readBrowserFile()
        if (!selected) return
      }

      const workflow = JSON.parse(selected.text)
      const validation = validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      setYoloMusicCustomKeyframeWorkflow({
        name: selected.name || 'Custom workflow',
        jsonText: JSON.stringify(workflow, null, 2),
        updatedAt: Date.now(),
      })
      setYoloMusicKeyframeWorkflowId(CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID)
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded custom keyframe workflow: ${selected.name || 'Custom workflow'}`
        : `Custom keyframe workflow loaded but is not ready: ${validation.message}`)
    } catch (error) {
      const message = error?.message || 'Could not import custom workflow'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [addComfyLog, setYoloMusicKeyframeWorkflowId])

  const handleOpenYoloMusicCustomKeyframeWorkflowInComfyUi = useCallback(async () => {
    try {
      setCustomWorkflowBridgeTarget('music-keyframe')
      const hasLoadedWorkflow = Boolean(String(yoloMusicCustomKeyframeWorkflow?.jsonText || '').trim())
      let workflow = null
      let label = ''
      let starterLoaded = false

      if (hasLoadedWorkflow) {
        workflow = JSON.parse(yoloMusicCustomKeyframeWorkflow.jsonText || '')
        label = yoloMusicCustomKeyframeWorkflow.name || 'Custom keyframe workflow'
      } else {
        const starter = await createYoloMusicCustomKeyframeStarter()
        workflow = starter.workflow
        label = starter.name
        starterLoaded = true
        setYoloMusicCustomKeyframeWorkflow({
          name: starter.name,
          jsonText: starter.jsonText,
          updatedAt: Date.now(),
        })
        setYoloMusicKeyframeWorkflowId(CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID)
      }

      const validation = validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
      if (!validation.ok) {
        setFormError(validation.message)
        addComfyLog('warning', `Custom keyframe workflow is not ready: ${validation.message}`)
        return
      }

      const result = await openApiWorkflowInComfyUi(workflow, { label })
      if (result.success) {
        setFormError(null)
        addComfyLog('info', result.hint || `${starterLoaded ? 'Loaded the starter and opened' : 'Opened'} ${label} in the embedded ComfyUI tab.`)
        return
      }

      setFormError(result.error || 'Could not open custom workflow in ComfyUI.')
      addComfyLog('error', result.error || 'Could not open custom workflow in ComfyUI.')
    } catch (error) {
      const message = error?.message || 'Could not open custom workflow in ComfyUI.'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [
    addComfyLog,
    createYoloMusicCustomKeyframeStarter,
    setYoloMusicKeyframeWorkflowId,
    yoloMusicCustomKeyframeWorkflow,
  ])

  const handleClearYoloMusicCustomKeyframeWorkflow = useCallback(() => {
    setYoloMusicCustomKeyframeWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    setFormError(null)
    addComfyLog('status', 'Cleared custom keyframe workflow.')
  }, [addComfyLog])

  const handleImportYoloMusicCustomVideoWorkflow = useCallback(async () => {
    setCustomWorkflowBridgeTarget('music-video')
    const readBrowserFile = () => new Promise((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'application/json,.json'
      input.onchange = async () => {
        const file = input.files?.[0] || null
        if (!file) {
          resolve(null)
          return
        }
        const text = await file.text()
        resolve({ name: file.name, text })
      }
      input.click()
    })

    try {
      let selected = null
      if (isElectron() && window.electronAPI?.selectFile && window.electronAPI?.readFile) {
        const filePath = await window.electronAPI.selectFile({
          title: 'Select custom ComfyUI video workflow JSON',
          filters: [
            { name: 'ComfyUI Workflow JSON', extensions: ['json'] },
            { name: 'All Files', extensions: ['*'] },
          ],
        })
        if (!filePath) return
        const readResult = await window.electronAPI.readFile(filePath, { encoding: 'utf8' })
        if (!readResult?.success) throw new Error(readResult?.error || 'Could not read workflow JSON')
        selected = {
          name: String(filePath).split(/[\\/]/).pop() || 'Custom workflow',
          text: readResult.data,
        }
      } else {
        selected = await readBrowserFile()
        if (!selected) return
      }

      const workflow = JSON.parse(selected.text)
      const validation = validateCustomVideoWorkflow(workflow)
      setYoloMusicCustomVideoWorkflow({
        name: selected.name || 'Custom workflow',
        jsonText: JSON.stringify(workflow, null, 2),
        updatedAt: Date.now(),
      })
      setYoloMusicVideoWorkflowId(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded custom video workflow: ${selected.name || 'Custom workflow'}`
        : `Custom video workflow loaded but is not ready: ${validation.message}`)
    } catch (error) {
      const message = error?.message || 'Could not import custom video workflow'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [addComfyLog, setYoloMusicVideoWorkflowId])

  const handleOpenYoloMusicCustomVideoWorkflowInComfyUi = useCallback(async () => {
    try {
      setCustomWorkflowBridgeTarget('music-video')
      const hasLoadedWorkflow = Boolean(String(yoloMusicCustomVideoWorkflow?.jsonText || '').trim())
      let workflow = null
      let label = ''
      let starterLoaded = false

      if (hasLoadedWorkflow) {
        workflow = JSON.parse(yoloMusicCustomVideoWorkflow.jsonText || '')
        label = yoloMusicCustomVideoWorkflow.name || 'Custom video workflow'
      } else {
        const starter = await createYoloMusicCustomVideoStarter()
        workflow = starter.workflow
        label = starter.name
        starterLoaded = true
        setYoloMusicCustomVideoWorkflow({
          name: starter.name,
          jsonText: starter.jsonText,
          updatedAt: Date.now(),
        })
        setYoloMusicVideoWorkflowId(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
      }

      const validation = validateCustomVideoWorkflow(workflow)
      if (!validation.ok) {
        setFormError(validation.message)
        addComfyLog('warning', `Custom video workflow is not ready: ${validation.message}`)
        return
      }

      const result = await openApiWorkflowInComfyUi(workflow, { label })
      if (result.success) {
        setFormError(null)
        addComfyLog('info', result.hint || `${starterLoaded ? 'Loaded the starter and opened' : 'Opened'} ${label} in the embedded ComfyUI tab.`)
        return
      }

      setFormError(result.error || 'Could not open custom video workflow in ComfyUI.')
      addComfyLog('error', result.error || 'Could not open custom video workflow in ComfyUI.')
    } catch (error) {
      const message = error?.message || 'Could not open custom video workflow in ComfyUI.'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [
    addComfyLog,
    createYoloMusicCustomVideoStarter,
    setYoloMusicVideoWorkflowId,
    yoloMusicCustomVideoWorkflow,
  ])

  // Opens a starter in the ComfyUI tab and nothing else: the workflow in use
  // stays as it is, so this can be offered at any time.
  const handleOpenYoloMusicCustomStarter = useCallback(async (kind = 'keyframe') => {
    try {
      // For people who build workflows: the named nodes, each with a note,
      // laid out ready to connect to a model.
      const label = kind === 'video' ? 'Video starter' : 'Picture starter'
      const result = await openUiWorkflowInComfyUi(kind === 'video' ? buildVideoStarter() : buildPictureStarter(), { label })
      if (result.success) {
        setFormError(null)
        addComfyLog('info', result.hint || `Opened the ${label.toLowerCase()} in the ComfyUI tab.`)
        return
      }
      setFormError(result.error || 'Could not open the starter in ComfyUI.')
      addComfyLog('error', result.error || 'Could not open the starter in ComfyUI.')
    } catch (error) {
      const message = error?.message || 'Could not open the starter in ComfyUI.'
      setFormError(message)
      addComfyLog('error', message)
    }
  }, [addComfyLog])

  const handleClearYoloMusicCustomVideoWorkflow = useCallback(() => {
    setYoloMusicCustomVideoWorkflow({ ...EMPTY_CUSTOM_KEYFRAME_WORKFLOW })
    setFormError(null)
    addComfyLog('status', 'Cleared custom video workflow.')
  }, [addComfyLog])

  const handleUseYoloMusicLibraryWorkflow = useCallback(async (libraryId, kind = 'keyframe') => {
    const isVideo = kind === 'video'
    setCustomWorkflowBridgeTarget(isVideo ? 'music-video' : 'music-keyframe')
    try {
      const converted = await convertCustomLibraryWorkflowToApi(libraryId)
      if (!converted?.success) throw new Error(converted?.error || 'Could not convert the saved workflow.')

      const validation = isVideo
        ? validateCustomVideoWorkflow(converted.apiWorkflow)
        : validateCustomKeyframeWorkflow(converted.apiWorkflow, { requireInputImage: false })
      const record = {
        name: converted.title || 'Saved workflow',
        jsonText: JSON.stringify(converted.apiWorkflow, null, 2),
        updatedAt: Date.now(),
      }
      if (isVideo) {
        setYoloMusicCustomVideoWorkflow(record)
        setYoloMusicVideoWorkflowId(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
      } else {
        setYoloMusicCustomKeyframeWorkflow(record)
        setYoloMusicKeyframeWorkflowId(CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID)
      }
      setFormError(validation.ok ? null : validation.message)
      addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
        ? `Loaded saved workflow into the custom ${isVideo ? 'video' : 'keyframe'} slot: ${record.name}`
        : `Saved workflow "${record.name}" loaded but is not ready: ${validation.message}`)
      return { success: true }
    } catch (error) {
      const message = error?.message || 'Could not load the saved workflow.'
      setFormError(message)
      addComfyLog('error', message)
      return { success: false, error: message }
    }
  }, [addComfyLog, setYoloMusicKeyframeWorkflowId, setYoloMusicVideoWorkflowId])

  const handleCheckYoloMusicCustomKeyframeBridge = useCallback(async ({ silent = false } = {}) => {
    const bridge = typeof window !== 'undefined' ? window.electronAPI?.comfyBridge : null
    if (!bridge?.getStatus) {
      const unavailable = normalizeComfyStudioBridgeStatus({
        state: 'unavailable',
        installed: false,
        message: 'Velorn Bridge is only available in the desktop app.',
      })
      setYoloMusicCustomKeyframeBridgeStatus(unavailable)
      if (!silent) addComfyLog('warning', unavailable.message)
      return unavailable
    }

    setYoloMusicCustomKeyframeBridgeBusy(true)
    try {
      const result = await bridge.getStatus()
      const next = normalizeComfyStudioBridgeStatus(result)
      setYoloMusicCustomKeyframeBridgeStatus(next)
      if (!silent) {
        addComfyLog(next.installed ? 'ok' : 'status', next.message)
      }
      return next
    } catch (error) {
      const next = normalizeComfyStudioBridgeStatus({
        state: 'unavailable',
        installed: false,
        error: error?.message || 'Could not check the Velorn Bridge.',
      })
      setYoloMusicCustomKeyframeBridgeStatus(next)
      if (!silent) addComfyLog('error', next.message)
      return next
    } finally {
      setYoloMusicCustomKeyframeBridgeBusy(false)
    }
  }, [addComfyLog])

  useEffect(() => {
    const keyframeCustom = String(yoloMusicKeyframeWorkflowId || '').trim() === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    const videoCustom = String(yoloMusicVideoWorkflowId || '').trim() === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
    const adCustom = Boolean(String(yoloAdCustomKeyframeWorkflow?.jsonText || '').trim())
    const generateCustom = (
      String(workflowId || '').trim() === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
      || String(workflowId || '').trim() === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID
    )
    if (!keyframeCustom && !videoCustom && !adCustom && !generateCustom) return
    void handleCheckYoloMusicCustomKeyframeBridge({ silent: true })
  }, [handleCheckYoloMusicCustomKeyframeBridge, workflowId, yoloAdCustomKeyframeWorkflow, yoloMusicKeyframeWorkflowId, yoloMusicVideoWorkflowId])

  useEffect(() => {
    const handleBridgeMessage = (event) => {
      const data = event?.data
      if (!data || data.source !== COMFYSTUDIO_BRIDGE_SOURCE || data.type !== 'api-workflow') return
      const workflow = data.workflow
      if (!workflow || typeof workflow !== 'object' || Array.isArray(workflow)) {
        addComfyLog('warning', 'ComfyUI sent an empty workflow. Export as API JSON is still available as a fallback.')
        return
      }

      try {
        const name = String(data.name || '').trim() || 'ComfyUI current graph'
        const target = ['music-video', 'ad-keyframe', 'generate-image', 'generate-video'].includes(customWorkflowBridgeTarget)
          ? customWorkflowBridgeTarget
          : 'music-keyframe'
        const isVideoTarget = target === 'music-video' || target === 'generate-video'
        const validation = isVideoTarget
          ? validateCustomVideoWorkflow(workflow, { requireInputImage: target === 'music-video' })
          : validateCustomKeyframeWorkflow(workflow, { requireInputImage: false })
        if (target === 'music-video') {
          setYoloMusicCustomVideoWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
          setYoloMusicVideoWorkflowId(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
        } else if (target === 'generate-video') {
          setCustomGenerateVideoWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
          selectGenerateCustomWorkflow('video')
        } else if (target === 'generate-image') {
          setCustomGenerateImageWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
          selectGenerateCustomWorkflow('image')
        } else if (target === 'ad-keyframe') {
          setYoloAdCustomKeyframeWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
        } else {
          setYoloMusicCustomKeyframeWorkflow({
            name,
            jsonText: JSON.stringify(workflow, null, 2),
            updatedAt: Date.now(),
          })
          setYoloMusicKeyframeWorkflowId(CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID)
        }
        setFormError(validation.ok ? null : validation.message)
        const targetLabel = target === 'music-video'
          ? 'video'
          : target === 'music-keyframe'
            ? 'keyframe'
            : target === 'ad-keyframe'
              ? 'ad keyframe'
              : target === 'generate-video'
                ? 'Generate video'
                : 'Generate image'
        addComfyLog(validation.ok ? 'ok' : 'warning', validation.ok
          ? `Received custom ${targetLabel} workflow from ComfyUI: ${name}`
          : `Received workflow from ComfyUI but it needs attention: ${validation.message}`)
        window.dispatchEvent(new CustomEvent('comfystudio-open-generate-tab', {
          detail: { source: COMFYSTUDIO_BRIDGE_SOURCE },
        }))
      } catch (error) {
        const message = error?.message || 'Could not import the workflow sent from ComfyUI.'
        setFormError(message)
        addComfyLog('error', message)
      }
    }

    window.addEventListener('message', handleBridgeMessage)
    return () => window.removeEventListener('message', handleBridgeMessage)
  }, [
    addComfyLog,
    customWorkflowBridgeTarget,
    selectGenerateCustomWorkflow,
    setYoloAdCustomKeyframeWorkflow,
    setYoloMusicKeyframeWorkflowId,
    setYoloMusicVideoWorkflowId,
  ])

  const handleYoloMusicTranscribeSrt = useCallback(async (options = {}) => {
    if (!yoloMusicAudioAsset) {
      const message = 'Select the song audio asset first'
      setFormError(message)
      throw new Error(message)
    }
    if (yoloMusicTranscribingSrt) {
      throw new Error('Music Video transcription is already running.')
    }

    const providedLyricsText = String(yoloMusicProvidedLyrics || '').trim()
    const providedLyricsLines = getPlainMusicLyricLines(providedLyricsText)
    const shouldAlignProvidedLyrics = Boolean(yoloMusicAlignProvidedLyrics && providedLyricsLines.length > 0)
    const outputLyricsText = String(yoloMusicLyrics || '').trim()
    const effectiveLanguage = String(options.language || yoloMusicAsrLanguage || 'English').trim()

    if (outputLyricsText && !shouldAlignProvidedLyrics) {
      if (options.replaceExisting !== true) {
        if (options.interactive === false) {
          throw new Error('Lyrics/SRT already exists. Set replaceExisting to true to explicitly replace it.')
        }
        const shouldReplace = window.confirm(
          'Replace the current Lyrics/SRT text with a fresh transcription from the selected song audio?'
        )
        if (!shouldReplace) return { cancelled: true }
      }
    }

    setFormError(null)
    setYoloMusicTranscribingSrt(true)
    setYoloMusicTranscriptionStatus(shouldAlignProvidedLyrics
      ? 'Preparing ASR timing pass for provided lyrics...'
      : 'Preparing Qwen ASR transcription...')

    try {
      const result = await transcribeAsset(yoloMusicAudioAsset, {
        // Pinned to Qwen3-ASR: proven on sung vocals over instrumentals.
        // Unpin once whisper has been A/B'd on a real song.
        engine: 'comfyui',
        language: effectiveLanguage,
        onProgress: (progress) => {
          setYoloMusicTranscriptionStatus(progress?.message || (shouldAlignProvidedLyrics
            ? 'Detecting vocal timing from song audio...'
            : 'Transcribing song audio...'))
        },
      })
      let timingResult = shouldAlignProvidedLyrics
        ? buildSrtFromProvidedLyricsAndAsrTiming(providedLyricsText, result?.cues || [], result?.words || [])
        : {
            cues: result?.cues || [],
            firstStart: Array.isArray(result?.cues) && result.cues.length > 0 ? Number(result.cues[0]?.start) || 0 : null,
            srt: formatCaptionCuesAsSrt(result?.cues || []),
            cueCount: result?.cues?.length || 0,
          }
      const srt = timingResult.srt
      if (!srt.trim()) {
        throw new Error('The transcription completed, but no SRT cues were produced.')
      }

      setYoloMusicLyrics(srt)
      if (shouldAlignProvidedLyrics) {
        const sourceNote = timingResult.timingSource === 'asr-word-alignment'
          ? ' using raw ASR word timings'
          : ''
        setYoloMusicTranscriptionStatus(`Aligned ${timingResult.lyricLineCount} provided lyric line${timingResult.lyricLineCount === 1 ? '' : 's'} to ${timingResult.cueCount} ASR timing cue${timingResult.cueCount === 1 ? '' : 's'}${sourceNote}.`)
        addComfyLog('status', `Music video lyric timing generated from ${yoloMusicAudioAsset.name || 'song audio'} without replacing provided lyrics`)
      } else {
        setYoloMusicTranscriptionStatus(`Transcribed ${result.cues.length} timed lyric line${result.cues.length === 1 ? '' : 's'} into SRT.`)
        addComfyLog('status', `Music video SRT generated from ${yoloMusicAudioAsset.name || 'song audio'}`)
      }
      return {
        success: true,
        alignedProvidedLyrics: shouldAlignProvidedLyrics,
        cueCount: Number(timingResult.cueCount) || 0,
        lyricLineCount: Number(timingResult.lyricLineCount) || null,
        timingSource: timingResult.timingSource || 'asr',
        srt,
      }
    } catch (error) {
      const message = error?.message || 'Unknown transcription error'
      setFormError(`Could not transcribe song audio: ${message}`)
      setYoloMusicTranscriptionStatus('')
      throw error
    } finally {
      setYoloMusicTranscribingSrt(false)
    }
  }, [
    addComfyLog,
    yoloMusicAlignProvidedLyrics,
    yoloMusicAsrLanguage,
    yoloMusicAudioAsset,
    yoloMusicLyrics,
    yoloMusicProvidedLyrics,
    yoloMusicTranscribingSrt,
  ])
  // Resolved cast: hydrate each entry's assetId to a real image asset so the
  // planner can read label/slug/assetId uniformly. Entries with missing
  // assets are dropped (they show up as "unset" rows in the UI).
  const yoloMusicResolvedCast = useMemo(() => {
    if (!Array.isArray(yoloMusicCast)) return []
    return yoloMusicCast
      .map((entry) => {
        const asset = assets.find((a) => a?.id === entry?.assetId && a?.type === 'image') || null
        if (!asset) return null
        const slug = (entry?.slug && entry.slug.trim()) || normalizeCastSlug(entry?.label || '')
        const label = (entry?.label && entry.label.trim()) || slug || 'Artist'
        return {
          id: String(entry.id || asset.id),
          slug: slug || normalizeCastSlug(label),
          label,
          assetId: asset.id,
          role: entry?.role || 'lead',
          notes: String(entry?.notes || '').trim(),
        }
      })
      .filter(Boolean)
  }, [yoloMusicCast, assets])
  // Places whose picture is really in the project.
  const yoloMusicResolvedPlaces = useMemo(() => (
    (Array.isArray(yoloMusicPlaces) ? yoloMusicPlaces : []).filter((entry) => (
      entry?.slug && assets.some((asset) => asset?.id === entry.assetId && asset?.type === 'image')
    ))
  ), [yoloMusicPlaces, assets])
  // Active alt-script derivation.
  //
  // `yoloMusicActiveScriptId === null` means the user is editing the master
  // script (yoloMusicScript). Any other id selects the matching alt script
  // from yoloMusicAltScripts. If the id references a slot that was deleted
  // out from under us (shouldn't normally happen, but persisted state +
  // code edits could race), we fall back to master silently rather than
  // error out.
  const yoloMusicActiveAltScript = useMemo(() => {
    if (!yoloMusicActiveScriptId) return null
    return yoloMusicAltScripts.find((entry) => entry.id === yoloMusicActiveScriptId) || null
  }, [yoloMusicActiveScriptId, yoloMusicAltScripts])
  const yoloMusicIsMasterActive = !yoloMusicActiveAltScript
  // Self-heal: if the selected id doesn't match any slot, snap back to
  // master so the textarea doesn't silently bind to a phantom entry.
  useEffect(() => {
    if (yoloMusicActiveScriptId && !yoloMusicActiveAltScript) {
      setYoloMusicActiveScriptId(null)
    }
  }, [yoloMusicActiveScriptId, yoloMusicActiveAltScript])
  /**
   * Live parse preview for every alt script, keyed by slot id.
   *
   * Each entry is one of:
   *   { state: 'empty' }
   *     — slot has no script text yet (user just created the tab and hasn't
   *       pasted the LLM output in).
   *   { state: 'unparsed', warnings }
   *     — script text exists but the parser could not produce a single shot.
   *       The user pasted something, but it doesn't conform to the shot
   *       grammar (probably an LLM that ignored the format spec).
   *   { state: 'ok' | 'warning', shotCount, totalLengthSec, coverageGaps, warnings, scenes }
   *     — parsed cleanly. 'warning' whenever the planner flagged issues
   *       (unresolved artist, SRT drift, overlap, etc.).
   *
   * Cast is intentionally set to [] for alt scripts because b-roll passes
   * omit Artist fields entirely and alt performance passes use the same
   * cast as the master (warnings about unresolved names would be noise
   * on a b-roll pass). This means alt plans won't carry identity refs —
   * that's the right default until we wire alt passes into generation.
   *
   * Pure-derived state — no mutation. Recomputing on every script edit is
   * fine because the parser is synchronous and the alt script count stays
   * small in practice.
   */
  const yoloMusicAltParseResults = useMemo(() => {
    const out = {}
    for (const alt of yoloMusicAltScripts) {
      const script = String(alt?.script || '').trim()
      if (!script) {
        out[alt.id] = { state: 'empty' }
        continue
      }
      const { scenes, warnings } = buildMusicVideoPlanFromScript({
        script,
        lyrics: yoloMusicLyrics,
        concept: yoloMusicConcept,
        styleNotes: yoloMusicStyleNotes,
        targetDuration: yoloMusicTargetDuration,
        songDurationSeconds: yoloMusicSongDurationSeconds,
        cast: [],
      })
      // Cast-resolution warnings are noise on alts (cast is empty by design).
      // Filter them here so the tab status dot + parse preview match what the
      // eventual Build Plan writes.
      const IRRELEVANT_KINDS_FOR_ALT = new Set(['unresolved-artist-override', 'too-many-artists'])
      const filteredWarnings = Array.isArray(warnings)
        ? warnings.filter((w) => !IRRELEVANT_KINDS_FOR_ALT.has(w?.kind))
        : []
      if (!Array.isArray(scenes) || scenes.length === 0) {
        out[alt.id] = { state: 'unparsed', warnings: filteredWarnings }
        continue
      }
      let shotCount = 0
      let totalLengthSec = 0
      const ranges = []
      for (const scene of scenes) {
        for (const shot of scene?.shots || []) {
          shotCount += 1
          const len = Number(shot?.durationSeconds ?? shot?.length ?? 0) || 0
          const start = Number(shot?.audioStart ?? 0) || 0
          totalLengthSec += len
          if (len > 0) ranges.push({ start, end: start + len })
        }
      }
      const coverageGaps = yoloMusicSongDurationSeconds > 0
        ? computeCoverageGaps(ranges, yoloMusicSongDurationSeconds, 0.5)
        : []
      const safeWarnings = filteredWarnings
      out[alt.id] = {
        state: safeWarnings.length > 0 ? 'warning' : 'ok',
        shotCount,
        totalLengthSec,
        coverageGaps,
        warnings: safeWarnings,
        scenes,
      }
    }
    return out
  }, [
    yoloMusicAltScripts,
    yoloMusicLyrics,
    yoloMusicConcept,
    yoloMusicStyleNotes,
    yoloMusicTargetDuration,
    yoloMusicSongDurationSeconds,
  ])
  const yoloMusicActiveAltParse = yoloMusicActiveAltScript
    ? yoloMusicAltParseResults[yoloMusicActiveAltScript.id] || { state: 'empty' }
    : null
  // One-time migration: if the user has a legacy single-artist selection but
  // no cast entries yet, seed the cast with that artist as a "lead" member
  // named "Artist". After that, the legacy field goes dormant and the cast
  // roster is the source of truth.
  const musicCastMigrationRanRef = useRef(false)
  useEffect(() => {
    if (musicCastMigrationRanRef.current) return
    if (assets.length === 0) return
    if (yoloMusicCast.length > 0) {
      musicCastMigrationRanRef.current = true
      return
    }
    if (!yoloMusicArtistAssetId) {
      musicCastMigrationRanRef.current = true
      return
    }
    const legacyAsset = assets.find((a) => a?.id === yoloMusicArtistAssetId && a?.type === 'image')
    if (!legacyAsset) {
      musicCastMigrationRanRef.current = true
      return
    }
    musicCastMigrationRanRef.current = true
    setYoloMusicCast([{
      id: `cast-${Date.now()}-seed`,
      slug: 'artist',
      label: 'Artist',
      assetId: yoloMusicArtistAssetId,
      role: 'lead',
      notes: '',
    }])
  }, [assets, yoloMusicArtistAssetId, yoloMusicCast])
  const yoloAdReferenceStyleNotes = useMemo(() => buildAdReferenceStyleNotes({
    hasProduct: Boolean(yoloAdProductAsset),
    hasModel: Boolean(yoloAdModelAsset),
    productName: yoloAdProductAsset?.name || '',
    modelName: yoloAdModelAsset?.name || '',
    productDisplayName: yoloAdProductName,
    brandName: yoloAdBrandName,
    palette: yoloAdColorPalette,
    constraints: yoloAdLogoConstraints,
    spokespersonRole: yoloAdSpokespersonRole,
    wardrobeNotes: yoloAdWardrobeNotes,
    formatLabel: yoloSelectedAdFormatPreset?.label || '',
    platformLabel: yoloSelectedAdPlatformPreset?.label || '',
    consistency: yoloAdConsistency,
  }), [
    yoloAdConsistency,
    yoloAdProductName,
    yoloAdBrandName,
    yoloAdColorPalette,
    yoloAdLogoConstraints,
    yoloAdSpokespersonRole,
    yoloAdWardrobeNotes,
    yoloSelectedAdFormatPreset?.label,
    yoloSelectedAdPlatformPreset?.label,
    yoloAdModelAsset?.name,
    yoloAdProductAsset?.name,
    yoloAdModelAsset,
    yoloAdProductAsset,
  ])
  useEffect(() => {
    const cleaned = sanitizeDirectorStyleNotesInput(yoloStyleNotes)
    if (cleaned !== yoloStyleNotes) {
      setYoloStyleNotes(cleaned)
    }
  }, [yoloStyleNotes])
  const currentYoloAdPlanSignature = useMemo(() => createYoloPlanSignature({
    mode: 'ad',
    script: yoloScript,
    styleNotes: sanitizeDirectorStyleNotesInput(yoloStyleNotes),
    referenceStyleNotes: yoloAdReferenceStyleNotes,
    targetDuration: yoloTargetDuration,
    shotsPerScene: yoloShotsPerScene,
    anglesPerShot: yoloAnglesPerShot,
    takesPerAngle: yoloTakesPerAngle,
    productAssetId: yoloAdProductAsset?.id || '',
    modelAssetId: yoloAdModelAsset?.id || '',
    voiceoverAssetId: yoloAdVoiceoverAsset?.id || '',
    productName: yoloAdProductName,
    brandName: yoloAdBrandName,
    colorPalette: yoloAdColorPalette,
    logoConstraints: yoloAdLogoConstraints,
    spokespersonRole: yoloAdSpokespersonRole,
    wardrobeNotes: yoloAdWardrobeNotes,
    formatPreset: yoloAdFormatPreset,
    platformPreset: yoloAdPlatformPreset,
    consistency: yoloAdConsistency,
  }), [
    yoloAdConsistency,
    yoloAdProductAsset?.id,
    yoloAdModelAsset?.id,
    yoloAdVoiceoverAsset?.id,
    yoloAdProductName,
    yoloAdBrandName,
    yoloAdColorPalette,
    yoloAdLogoConstraints,
    yoloAdSpokespersonRole,
    yoloAdWardrobeNotes,
    yoloAdFormatPreset,
    yoloAdPlatformPreset,
    yoloAdReferenceStyleNotes,
    yoloAnglesPerShot,
    yoloScript,
    yoloShotsPerScene,
    yoloStyleNotes,
    yoloTakesPerAngle,
    yoloTargetDuration,
  ])
  /**
   * Build a music-mode plan signature for an arbitrary script/style-notes
   * pair. Used by:
   *   - `currentYoloMusicPlanSignature` (master)
   *   - Per-alt-slot signature comparisons (stale-plan detection)
   *   - `buildYoloMusicPlan` writing a fresh signature after build
   *
   * Both arguments fall back to current state, so callers that don't care
   * about overrides (e.g. master) can call `makeMusicPlanSignature()`.
   *
   * The signature includes castSignature and artistAssetId even though
   * alt passes intentionally omit cast from the planner — the inputs still
   * affect the generated plan-shape downstream (keyframe refs, variant
   * fan-out), so we want a rebuild prompt when those change.
   */
  const makeMusicPlanSignature = useCallback(({
    script,
    concept,
    styleNotes,
    audioAssetId,
    audioKind,
    artistAssetId,
    cast,
    lyrics: lyricsOverride,
    targetDuration,
    qualityProfile,
  } = {}) => createYoloPlanSignature({
    mode: 'music',
    audioAssetId: String(audioAssetId ?? yoloMusicAudioAssetId ?? ''),
    audioKind: String(audioKind ?? yoloMusicAudioKind),
    // Legacy field kept in the signature only for migration continuity. Once
    // the cast is populated the planner ignores it, but including it here
    // ensures "I just converted my legacy artist to cast[0]" still invalidates
    // the cached plan and prompts a rebuild.
    artistAssetId: String(artistAssetId ?? yoloMusicArtistAssetId ?? ''),
    castSignature: (Array.isArray(cast) ? cast : yoloMusicResolvedCast)
      .map((c) => `${c.slug}:${c.assetId}:${c.role || ''}`)
      .join('|'),
    lyrics: String(lyricsOverride ?? yoloMusicLyrics),
    script: String(script ?? yoloMusicScript),
    concept: String(concept ?? yoloMusicConcept),
    styleNotes: String(styleNotes ?? yoloMusicStyleNotes),
    targetDuration: Number(targetDuration ?? yoloMusicTargetDuration),
    qualityProfile: String(qualityProfile ?? yoloMusicQualityProfile),
  }), [
    yoloMusicAudioAssetId,
    yoloMusicAudioKind,
    yoloMusicArtistAssetId,
    yoloMusicConcept,
    yoloMusicLyrics,
    yoloMusicQualityProfile,
    yoloMusicResolvedCast,
    yoloMusicResolvedPlaces,
    yoloMusicScript,
    yoloMusicStyleNotes,
    yoloMusicTargetDuration,
  ])
  const currentYoloMusicPlanSignature = useMemo(
    () => makeMusicPlanSignature({ script: yoloMusicScript }),
    [makeMusicPlanSignature, yoloMusicScript]
  )
  const yoloAdPlanIsStale = yoloPlan.length > 0 && yoloPlanSignature !== currentYoloAdPlanSignature
  const yoloMusicPlanIsStale = yoloMusicPlan.length > 0 && yoloMusicPlanSignature !== currentYoloMusicPlanSignature
  // Per-alt-slot staleness: a slot's plan is stale if it was built (plan.length > 0)
  // AND its persisted signature disagrees with a freshly-computed signature of its
  // current script. Keyed by slot id so the tab strip + stale-plan banner can read it.
  const yoloMusicAltPlanStaleness = useMemo(() => {
    const out = {}
    for (const alt of yoloMusicAltScripts) {
      const plan = Array.isArray(alt.plan) ? alt.plan : []
      if (plan.length === 0) {
        out[alt.id] = false
        continue
      }
      const currentSig = makeMusicPlanSignature({ script: alt.script })
      out[alt.id] = (alt.planSignature || '') !== currentSig
    }
    return out
  }, [yoloMusicAltScripts, makeMusicPlanSignature])
  const yoloMusicActiveTargetPlanIsStale = yoloMusicActiveScriptId
    ? Boolean(yoloMusicAltPlanStaleness[yoloMusicActiveScriptId])
    : yoloMusicPlanIsStale
  const yoloActivePlanIsStale = isYoloMusicMode ? yoloMusicActiveTargetPlanIsStale : yoloAdPlanIsStale
  // Active-target planner warnings: master warnings live in yoloMusicPlanWarnings,
  // alt-target warnings live on the slot itself. The UI consumer reads this
  // derived value so a single panel works for both.
  const yoloMusicActiveTargetPlanWarnings = useMemo(() => {
    if (!yoloMusicActiveScriptId) return yoloMusicPlanWarnings
    const slot = yoloMusicAltScripts.find((entry) => entry.id === yoloMusicActiveScriptId)
    return Array.isArray(slot?.planWarnings) ? slot.planWarnings : []
  }, [yoloMusicActiveScriptId, yoloMusicAltScripts, yoloMusicPlanWarnings])
  /**
   * Render the pass-switcher tab strip — Master + one chip per alt script,
   * each with badge, label, and a parse-status dot.
   *
   * Used in two places:
   *   - Script step (above the textarea) — always visible in the full form
   *   - Keyframes/Videos step banner — compact form so users can pivot
   *     between passes without bouncing back to the Script step
   *
   * `variant: 'full'` = Script-step chrome (larger click targets).
   * `variant: 'compact'` = banner chrome (smaller, fits on the banner row).
   *
   * Exposed as a plain function instead of a component so both render sites
   * can inline it cleanly without prop/children plumbing; closures over
   * state keep this cheap.
   */
  const renderPassTabStrip = (variant = 'full') => {
    const isCompact = variant === 'compact'
    const basePad = isCompact ? 'px-1.5 py-0.5' : 'px-2 py-1'
    const baseText = 'text-[10px]'
    const badgeSize = isCompact ? 'px-[5px] text-[8px]' : 'px-1 text-[8px]'
    const labelMax = isCompact ? 'max-w-[8rem]' : 'max-w-[12rem]'
    return (
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => setYoloMusicActiveScriptId(null)}
          className={`${basePad} ${baseText} rounded transition-colors ${
            yoloMusicIsMasterActive
              ? 'bg-sf-accent text-white'
              : 'bg-sf-dark-700 text-sf-text-secondary hover:text-sf-text-primary hover:bg-sf-dark-600'
          }`}
          title="The backbone performance script. Alt passes inherit its timings."
        >
          Master
        </button>
        {yoloMusicAltScripts.map((alt) => {
          const isActive = yoloMusicActiveScriptId === alt.id
          const badge = getMusicVideoPassBadge(alt.passType)
          const parse = yoloMusicAltParseResults[alt.id] || { state: 'empty' }
          const dotClass = (() => {
            switch (parse.state) {
              case 'ok':       return 'bg-emerald-400'
              case 'warning':  return 'bg-yellow-400'
              case 'unparsed': return 'bg-red-400'
              case 'empty':    return 'bg-sf-dark-500'
              default:         return 'bg-sf-dark-500'
            }
          })()
          const dotTitle = (() => {
            switch (parse.state) {
              case 'ok':       return `Parses cleanly · ${parse.shotCount} shots`
              case 'warning':  return `Parses with ${parse.warnings.length} warning${parse.warnings.length === 1 ? '' : 's'}`
              case 'unparsed': return 'Script pasted but could not be parsed — check the shot grammar.'
              case 'empty':    return 'Empty — paste the LLM output into the textarea to parse.'
              default:         return ''
            }
          })()
          return (
            <button
              key={alt.id}
              type="button"
              onClick={() => setYoloMusicActiveScriptId(alt.id)}
              className={`${basePad} ${baseText} rounded transition-colors flex items-center gap-1.5 ${
                isActive
                  ? 'bg-sf-accent text-white'
                  : 'bg-sf-dark-700 text-sf-text-secondary hover:text-sf-text-primary hover:bg-sf-dark-600'
              }`}
              title={`${getMusicVideoPassDisplayName(alt.passType)}${alt.variantDescriptor ? `: ${alt.variantDescriptor}` : ''}`}
            >
              <span className={`${badgeSize} py-0 rounded font-bold tracking-wider ${isActive ? 'bg-white/20' : 'bg-sf-dark-900/60'}`}>
                {badge}
              </span>
              <span className={`truncate ${labelMax}`}>{alt.label}</span>
              <span
                className={`h-1.5 w-1.5 rounded-full ${dotClass}`}
                title={dotTitle}
                aria-label={dotTitle}
              />
            </button>
          )
        })}
      </div>
    )
  }
  const yoloQueueNameLabel = useMemo(() => {
    if (isYoloMusicMode) {
      // Pull a human-friendly label from the selected audio asset name first,
      // then the concept/style-notes as fallbacks. Avoids blanks in the job
      // list when the user hasn't named anything.
      const audioAsset = assets.find((asset) => asset?.id === yoloMusicAudioAssetId) || null
      return (
        stripFileExtension(audioAsset?.name || '').trim()
        || String(yoloMusicConcept || '').trim()
        || summarizeSceneText(yoloMusicStyleNotes, 'music video')
      )
    }

    const anchorLabel = [yoloAdProductAsset?.name, yoloAdModelAsset?.name]
      .map((name) => stripFileExtension(name))
      .map((name) => String(name || '').trim())
      .filter(Boolean)
      .join(' ')

    return anchorLabel || summarizeSceneText(yoloScript, 'director ad')
  }, [
    assets,
    isYoloMusicMode,
    yoloAdModelAsset?.name,
    yoloAdProductAsset?.name,
    yoloMusicAudioAssetId,
    yoloMusicConcept,
    yoloMusicStyleNotes,
    yoloScript,
  ])

  const normalizeYoloAdSource = (value) => (
    String(value || '').trim().toLowerCase() === 'cloud' ? 'cloud' : 'local'
  )
  const normalizeYoloAdTier = (value) => {
    const normalized = String(value || '').trim().toLowerCase()
    if (normalized === 'low' || normalized === 'quality') return normalized
    if (normalized === 'draft') return 'low'
    if (normalized === 'balanced' || normalized === 'premium') return 'quality'
    return 'low'
  }
  const yoloAdRuntimeOptions = YOLO_AD_PROFILE_RUNTIME_OPTIONS
  const yoloNormalizedAdStoryboardTier = normalizeYoloAdTier(yoloAdStoryboardTier)
  const yoloNormalizedAdVideoTier = normalizeYoloAdTier(yoloAdVideoTier)
  const yoloStoryboardProfileRuntime = !isYoloMusicMode
    ? normalizeYoloAdSource(yoloAdStoryboardSource)
    : null
  const yoloVideoProfileRuntime = !isYoloMusicMode
    ? normalizeYoloAdSource(yoloAdVideoSource)
    : null
  const yoloStoryboardUsesCloudTier = !isYoloMusicMode && yoloStoryboardProfileRuntime === 'cloud'
  const yoloVideoUsesCloudTier = !isYoloMusicMode && yoloVideoProfileRuntime === 'cloud'
  const yoloStoryboardProfileRuntimeMeta = !isYoloMusicMode
    ? (yoloAdRuntimeOptions.find((runtime) => runtime.id === yoloStoryboardProfileRuntime) || null)
    : null
  const yoloVideoProfileRuntimeMeta = !isYoloMusicMode
    ? (yoloAdRuntimeOptions.find((runtime) => runtime.id === yoloVideoProfileRuntime) || null)
    : null
  const yoloStoryboardTierOptions = !isYoloMusicMode
    ? (YOLO_AD_STAGE_TIER_OPTIONS[yoloStoryboardProfileRuntime] || YOLO_AD_STAGE_TIER_OPTIONS.local)
    : []
  const yoloVideoTierOptions = !isYoloMusicMode
    ? (YOLO_AD_STAGE_TIER_OPTIONS[yoloVideoProfileRuntime] || YOLO_AD_STAGE_TIER_OPTIONS.local)
    : []
  const yoloSelectedStoryboardTierMeta = !isYoloMusicMode
    ? (yoloStoryboardTierOptions.find((option) => option.id === yoloNormalizedAdStoryboardTier) || null)
    : null
  const yoloSelectedVideoTierMeta = !isYoloMusicMode
    ? (yoloVideoTierOptions.find((option) => option.id === yoloNormalizedAdVideoTier) || null)
    : null
  const yoloAdStoryboardProfilesForRuntime = (
    !isYoloMusicMode
      ? (YOLO_AD_PROFILES[yoloStoryboardProfileRuntime] || YOLO_AD_PROFILES.local)
      : YOLO_AD_PROFILES.local
  )
  const yoloAdVideoProfilesForRuntime = (
    !isYoloMusicMode
      ? (YOLO_AD_PROFILES[yoloVideoProfileRuntime] || YOLO_AD_PROFILES.local)
      : YOLO_AD_PROFILES.local
  )
  const yoloMusicProfile = YOLO_MUSIC_PROFILES[yoloMusicQualityProfile] || YOLO_MUSIC_PROFILES.balanced
  const yoloAdStoryboardProfile = (
    yoloAdStoryboardProfilesForRuntime[yoloNormalizedAdStoryboardTier]
    || yoloAdStoryboardProfilesForRuntime.quality
    || yoloAdStoryboardProfilesForRuntime.low
    || {}
  )
  const yoloAdVideoProfile = (
    yoloAdVideoProfilesForRuntime[yoloNormalizedAdVideoTier]
    || yoloAdVideoProfilesForRuntime.quality
    || yoloAdVideoProfilesForRuntime.low
    || {}
  )
  const yoloAdSelectedLocalVideoWorkflow = useMemo(
    () => YOLO_AD_LOCAL_VIDEO_WORKFLOW_OPTIONS.find((option) => option.id === yoloAdLocalVideoWorkflowId) || YOLO_AD_LOCAL_VIDEO_WORKFLOW_OPTIONS[0],
    [yoloAdLocalVideoWorkflowId]
  )
  const yoloMusicSelectedVideoWorkflow = useMemo(() => {
    const saved = YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS.find((option) => option.id === yoloMusicVideoWorkflowId)
    if (saved) return saved
    const profileDefault = YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS.find((option) => option.id === yoloMusicProfile?.videoWorkflowId)
    return profileDefault || YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS[0]
  }, [yoloMusicProfile?.videoWorkflowId, yoloMusicVideoWorkflowId])
  const yoloStoryboardWorkflowId = String(
    isYoloMusicMode
      ? yoloMusicKeyframeWorkflowId || yoloMusicProfile?.storyboardWorkflowId
      : yoloAdStoryboardProfile?.storyboardWorkflowId
  ).trim()
  const yoloMusicCustomKeyframeValidation = useMemo(() => {
    const text = String(yoloMusicCustomKeyframeWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom workflow loaded yet.',
      }
    }
    try {
      return validateCustomKeyframeWorkflow(JSON.parse(text), { requireInputImage: false })
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [yoloMusicCustomKeyframeWorkflow])
  // Whether the person's own keyframe workflow still makes a picture when its
  // starting picture is left out (the picture is only an extra there). Then it
  // makes shots with nobody in them itself, instead of handing them to Z-Image.
  const [yoloMusicCustomRunsWithoutPicture, setYoloMusicCustomRunsWithoutPicture] = useState(false)
  useEffect(() => {
    let cancelled = false
    const pictureNodeId = yoloMusicCustomKeyframeValidation?.endpoints?.inputImage?.nodeId
    const outputNodeId = yoloMusicCustomKeyframeValidation?.endpoints?.outputImage?.nodeId
    if (!pictureNodeId || !outputNodeId) {
      setYoloMusicCustomRunsWithoutPicture(false)
      return undefined
    }
    ;(async () => {
      let answer = false
      try {
        const workflow = JSON.parse(String(yoloMusicCustomKeyframeWorkflow?.jsonText || ''))
        answer = runsWithoutPicture(workflow, pictureNodeId, await comfyui.getObjectInfoCached(), outputNodeId)
      } catch (_) {
        // ComfyUI could not be asked: keep today's behaviour (Z-Image for those shots).
        answer = false
      }
      if (!cancelled) setYoloMusicCustomRunsWithoutPicture(answer)
    })()
    return () => { cancelled = true }
  }, [yoloMusicCustomKeyframeValidation, yoloMusicCustomKeyframeWorkflow, isConnected])
  const yoloMusicCustomVideoValidation = useMemo(() => {
    const text = String(yoloMusicCustomVideoWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom video workflow loaded yet.',
      }
    }
    try {
      return validateCustomVideoWorkflow(JSON.parse(text))
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [yoloMusicCustomVideoWorkflow])
  const yoloAdCustomKeyframeValidation = useMemo(() => {
    const text = String(yoloAdCustomKeyframeWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom ad keyframe workflow loaded yet.',
      }
    }
    try {
      return validateCustomKeyframeWorkflow(JSON.parse(text), { requireInputImage: false })
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [yoloAdCustomKeyframeWorkflow])
  const customGenerateImageValidation = useMemo(() => {
    const text = String(customGenerateImageWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom image workflow loaded yet.',
      }
    }
    try {
      return validateCustomKeyframeWorkflow(JSON.parse(text), {
        requireInputImage: false,
        requirePrompt: false,
        validateOptionalEndpoints: false,
      })
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [customGenerateImageWorkflow])
  const customGenerateVideoValidation = useMemo(() => {
    const text = String(customGenerateVideoWorkflow?.jsonText || '').trim()
    if (!text) {
      return {
        ok: false,
        missing: [],
        warnings: [],
        endpoints: {},
        message: 'No custom video workflow loaded yet.',
      }
    }
    try {
      return validateCustomVideoWorkflow(JSON.parse(text), { requireInputImage: false })
    } catch (error) {
      return {
        ok: false,
        missing: ['workflow_json'],
        warnings: [],
        endpoints: {},
        message: error?.message || 'Workflow JSON could not be parsed.',
      }
    }
  }, [customGenerateVideoWorkflow])
  const customGenerateNeedsSetup = generationMode === 'single' && (
    (workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID && !customGenerateImageValidation.ok)
    || (workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID && !customGenerateVideoValidation.ok)
  )
  const customGenerateDisabledReason = workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
    ? customGenerateImageValidation.message
    : workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID
      ? customGenerateVideoValidation.message
      : ''
  const isGenerateDisabled = baseGenerateDisabled || customGenerateNeedsSetup
  const yoloDefaultVideoWorkflowId = String(
    isYoloMusicMode
      ? yoloMusicSelectedVideoWorkflow?.id
      : yoloVideoProfileRuntime === 'local'
        ? yoloAdSelectedLocalVideoWorkflow?.id
        : yoloAdVideoProfile?.videoWorkflowId
  ).trim()
  const yoloStoryboardSupportsReferenceAnchors = useMemo(() => (
    STORYBOARD_REFERENCE_WORKFLOW_IDS.has(String(yoloStoryboardWorkflowId || '').trim())
  ), [yoloStoryboardWorkflowId])
  const yoloSelectedVideoWorkflowIds = useMemo(
    () => (yoloDefaultVideoWorkflowId ? [yoloDefaultVideoWorkflowId] : []),
    [yoloDefaultVideoWorkflowId]
  )
  const imageResolutionOptions = useMemo(() => {
    switch (String(workflowId || '').trim()) {
      case 'z-image-turbo':
        return IMAGE_RESOLUTION_PRESET_GROUPS.enhanced
      case 'nano-banana-2':
      case 'nano-banana-pro':
      case 'grok-text-to-image':
        return IMAGE_RESOLUTION_PRESET_GROUPS.enhanced
      case 'gpt-image-2-t2i':
      case 'gpt-image-2-edit':
        return IMAGE_RESOLUTION_PRESET_GROUPS.gptImage2
      default:
        return []
    }
  }, [workflowId])
  const imageResolutionControlVisible = category === 'image' && imageResolutionOptions.length > 0
  const seedreamUsesInputResolution = workflowId === 'seedream-5-lite-image-edit'
  const selectedImageResolutionValue = useMemo(() => (
    `${imageResolution.width}x${imageResolution.height}`
  ), [imageResolution])
  const selectedAssetNativeResolution = useMemo(() => {
    const width = Number(selectedAsset?.settings?.width ?? selectedAsset?.width)
    const height = Number(selectedAsset?.settings?.height ?? selectedAsset?.height)
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) return null
    return { width, height }
  }, [selectedAsset])
  const effectiveImageResolution = useMemo(() => {
    if (seedreamUsesInputResolution && selectedAssetNativeResolution) {
      return selectedAssetNativeResolution
    }
    return imageResolution
  }, [imageResolution, seedreamUsesInputResolution, selectedAssetNativeResolution])
  const currentOutputResolution = useMemo(
    () => (category === 'image' ? effectiveImageResolution : resolution),
    [category, effectiveImageResolution, resolution]
  )
  const imageResolutionHelperText = useMemo(() => {
    switch (String(workflowId || '').trim()) {
      case 'z-image-turbo':
        return 'Local render sizes. Square 2K (2048x2048) uses significantly more VRAM.'
      case 'nano-banana-2':
      case 'nano-banana-pro':
      case 'grok-text-to-image':
        return 'These map to provider aspect ratio plus a 1K or 2K render tier.'
      case 'gpt-image-2-t2i':
      case 'gpt-image-2-edit':
        return 'GPT Image 2 only supports a strict size list; unsupported sizes are auto-mapped.'
      default:
        return ''
    }
  }, [workflowId])
  const yoloSelectedVideoWorkflowSupportsCustomFps = useMemo(() => {
    // Local workflows that honor a user-supplied FPS in their
    // modify*Workflow() helpers. Cloud partner-node workflows ignore
    // it (the provider returns its own FPS) so they stay excluded.
    const customFpsWorkflowIds = new Set(['wan22-i2v', 'ltx23-i2v', MUSIC_VIDEO_SHOT_WORKFLOW_ID, CUSTOM_MUSIC_VIDEO_WORKFLOW_ID])
    return yoloSelectedVideoWorkflowIds.some((id) => customFpsWorkflowIds.has(String(id || '').trim()))
  }, [yoloSelectedVideoWorkflowIds])
  const yoloSelectedVideoWorkflowLabel = useMemo(
    () => yoloSelectedVideoWorkflowIds.map(getWorkflowDisplayLabel).join(' + '),
    [yoloSelectedVideoWorkflowIds]
  )
  const currentWorkflowTierMeta = useMemo(
    () => getWorkflowTierMeta(workflowId),
    [workflowId]
  )
  const currentWorkflowRuntime = useMemo(
    () => getWorkflowHardwareInfo(workflowId)?.runtime || '',
    [workflowId]
  )
  const currentWorkflowRuntimeLabel = useMemo(
    () => formatWorkflowHardwareRuntime(workflowId),
    [workflowId]
  )
  const currentWorkflowUsesCloud = currentWorkflowRuntime === 'cloud'
  const yoloStoryboardTierSummary = useMemo(
    () => formatWorkflowTierSummary(yoloStoryboardWorkflowId),
    [yoloStoryboardWorkflowId]
  )
  const yoloVideoTargetTierSummary = useMemo(
    () => yoloSelectedVideoWorkflowIds.map((id) => formatWorkflowTierSummary(id)).join(' + '),
    [yoloSelectedVideoWorkflowIds]
  )
  const yoloSelectedAdStageRouting = useMemo(() => {
    if (isYoloMusicMode) return null
    const imageWorkflowId = String(yoloAdStoryboardProfile?.storyboardWorkflowId || '').trim()
    const videoWorkflowId = String(yoloDefaultVideoWorkflowId || yoloAdVideoProfile?.videoWorkflowId || '').trim()
    const imageLabel = imageWorkflowId === 'image-edit-model-product'
      ? 'Qwen Image Edit 2509'
      : imageWorkflowId === 'nano-banana-2'
        ? 'Nano Banana 2'
        : getWorkflowDisplayLabel(imageWorkflowId)
    const videoLabel = videoWorkflowId === 'kling-o3-i2v'
      ? 'Kling 3.0'
      : getWorkflowDisplayLabel(videoWorkflowId)
    return {
      imageWorkflowId,
      videoWorkflowId,
      imageLabel,
      videoLabel,
      storyboardSourceLabel: yoloStoryboardProfileRuntimeMeta?.label || yoloStoryboardProfileRuntime,
      videoSourceLabel: yoloVideoProfileRuntimeMeta?.label || yoloVideoProfileRuntime,
      storyboardTierLabel: yoloSelectedStoryboardTierMeta?.label || yoloNormalizedAdStoryboardTier,
      videoTierLabel: yoloSelectedVideoTierMeta?.label || yoloNormalizedAdVideoTier,
    }
  }, [
    isYoloMusicMode,
    yoloAdStoryboardProfile,
    yoloAdVideoProfile,
    yoloDefaultVideoWorkflowId,
    yoloStoryboardProfileRuntimeMeta,
    yoloStoryboardProfileRuntime,
    yoloVideoProfileRuntimeMeta,
    yoloVideoProfileRuntime,
    yoloSelectedStoryboardTierMeta,
    yoloNormalizedAdStoryboardTier,
    yoloSelectedVideoTierMeta,
    yoloNormalizedAdVideoTier,
  ])
  const yoloDependencyWorkflowIds = useMemo(() => Array.from(new Set([
    yoloStoryboardWorkflowId,
    ...yoloSelectedVideoWorkflowIds,
  ].map((workflow) => String(workflow || '').trim()).filter((workflow) => (
    workflow && workflow !== CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID && workflow !== CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
  )))), [
    yoloStoryboardWorkflowId,
    yoloSelectedVideoWorkflowIds,
  ])

  const runYoloDependencySnapshotCheck = useCallback(async () => {
    const requestVersion = yoloDependencyPanelVersionRef.current + 1
    yoloDependencyPanelVersionRef.current = requestVersion

    if (generationMode !== 'yolo') {
      setYoloDependencyPanel({
        status: 'idle',
        byWorkflow: {},
        checkedAt: Date.now(),
        error: '',
      })
      return null
    }

    if (!isConnected) {
      setYoloDependencyPanel((prev) => ({
        ...prev,
        status: 'offline',
        checkedAt: Date.now(),
        error: '',
      }))
      return null
    }

    if (yoloDependencyWorkflowIds.length === 0) {
      setYoloDependencyPanel({
        status: 'idle',
        byWorkflow: {},
        checkedAt: Date.now(),
        error: '',
      })
      return null
    }

    setYoloDependencyPanel((prev) => ({
      ...prev,
      status: 'checking',
      checkedAt: Date.now(),
      error: '',
    }))

    try {
      const results = await Promise.all(yoloDependencyWorkflowIds.map((workflow) => checkWorkflowDependencies(workflow)))
      if (yoloDependencyPanelVersionRef.current !== requestVersion) return null

      setYoloDependencyPanel({
        status: getDependencyAggregateStatus(results),
        byWorkflow: buildDependencyResultMap(results),
        checkedAt: Date.now(),
        error: '',
      })
      return results
    } catch (error) {
      if (yoloDependencyPanelVersionRef.current !== requestVersion) return null
      setYoloDependencyPanel((prev) => ({
        ...prev,
        status: 'error',
        checkedAt: Date.now(),
        error: error instanceof Error ? error.message : String(error || 'Dependency check failed'),
      }))
      return null
    }
  }, [generationMode, isConnected, yoloDependencyWorkflowIds])

  useEffect(() => {
    void runYoloDependencySnapshotCheck()
  }, [runYoloDependencySnapshotCheck])

  const yoloSceneCount = yoloActivePlan.length
  const yoloVariants = useMemo(() => flattenYoloPlanVariants(yoloActivePlan), [yoloActivePlan])
  const yoloQueueVariants = yoloVariants
  const yoloAdNativeTextEntries = useMemo(() => {
    if (isYoloMusicMode || !Array.isArray(yoloPlan) || yoloPlan.length === 0) return []
    const entries = []
    let cursor = 0
    for (const scene of yoloPlan) {
      for (const shot of scene?.shots || []) {
        const durationSeconds = Math.max(0.5, Number(shot?.durationSeconds) || 3)
        const textOverlay = String(shot?.textOverlay || '').trim()
        const endCard = String(shot?.endCard || '').trim()
        const adBeat = String(shot?.adBeat || '').trim().toLowerCase()
        if (textOverlay) {
          entries.push({
            kind: 'overlay',
            text: textOverlay,
            startTime: cursor + Math.min(0.25, durationSeconds * 0.12),
            duration: Math.max(1.2, durationSeconds - 0.35),
            sceneId: scene.id,
            shotId: shot.id,
          })
        }
        if (endCard || adBeat.includes('end')) {
          const endCardText = [
            yoloAdBrandName || 'Brand',
            yoloAdProductName,
            endCard || 'Call to action',
          ].filter(Boolean).join('\n')
          entries.push({
            kind: 'end-card',
            text: endCardText,
            startTime: cursor,
            duration: Math.max(1.5, durationSeconds),
            sceneId: scene.id,
            shotId: shot.id,
          })
        }
        cursor += durationSeconds
      }
    }
    return entries
  }, [isYoloMusicMode, yoloAdBrandName, yoloAdProductName, yoloPlan])
  const yoloStoryboardAssetMap = useMemo(() => {
    const map = new Map()
    for (const asset of assets) {
      const key = asset?.yolo?.key
      if (!key || asset?.yolo?.stage !== 'storyboard' || asset?.type !== 'image') continue
      const assetMode = asset?.yolo?.mode
      const modeMatches = yoloModeKey === 'music'
        ? assetMode === 'music'
        : assetMode !== 'music'
      if (!modeMatches) continue
      const existing = map.get(key)
      const assetTime = new Date(asset.createdAt || 0).getTime()
      const existingTime = existing ? new Date(existing.createdAt || 0).getTime() : -1
      if (!existing || assetTime >= existingTime) {
        map.set(key, asset)
      }
    }
    return map
  }, [assets, yoloModeKey])
  const yoloStoryboardReadyCount = useMemo(
    () => yoloQueueVariants.filter((variant) => yoloStoryboardAssetMap.has(variant.key)).length,
    [yoloQueueVariants, yoloStoryboardAssetMap]
  )
  // Global voice-audition cache (cross-project), hydrated from localStorage.
  const [voicePreviews, setVoicePreviews] = useState(() => readVoicePreviewCache())

  // LTX one-shot chain: compose a reference-anchored first frame, then animate
  // it with LTX i2v once the frame asset lands. Pending entries are matched to
  // the composed frame by a oneShotToken; firedOneShotTokensRef prevents the
  // watcher effect from queueing the animation twice.
  const [pendingLtxOneShots, setPendingLtxOneShots] = useState([])
  const firedOneShotTokensRef = useRef(new Set())

  // Per-shot generated voice clips (UGC voiceover step), keyed by variant.key.
  // Mirrors yoloStoryboardAssetMap but for audio assets stamped with
  // yolo.stage === 'voice'. One pinned voice per ad, one clip per spoken shot;
  // the video queue swaps LTX I2V -> IA2V when a clip exists for the shot.
  const yoloUgcVoiceAssetMap = useMemo(() => {
    const map = new Map()
    for (const asset of assets) {
      if (asset?.type !== 'audio') continue
      const meta = asset?.yolo || asset?.settings?.yolo || null
      if (!meta || meta.stage !== 'voice') continue
      const key = meta.variantKey || meta.key
      if (!key) continue
      const modeMatches = yoloModeKey === 'music' ? meta.mode === 'music' : meta.mode !== 'music'
      if (!modeMatches) continue
      const existing = map.get(key)
      const assetTime = new Date(asset.createdAt || 0).getTime()
      const existingTime = existing ? new Date(existing.createdAt || 0).getTime() : -1
      if (!existing || assetTime >= existingTime) map.set(key, asset)
    }
    return map
  }, [assets, yoloModeKey])
  const yoloCloudCreditRows = useMemo(() => {
    const rows = []
    const keyframeRunCount = yoloQueueVariants.length
    const keyframeWorkflowId = String(yoloStoryboardWorkflowId || '').trim()
    if (keyframeWorkflowId) {
      const keyframeCheck = yoloDependencyPanel.byWorkflow?.[keyframeWorkflowId] || null
      const keyframeRuntime = getWorkflowHardwareInfo(keyframeWorkflowId)?.runtime || ''
      rows.push({
        id: `keyframes:${keyframeWorkflowId}`,
        stageLabel: 'Keyframes',
        workflowId: keyframeWorkflowId,
        workflowLabel: getWorkflowDisplayLabel(keyframeWorkflowId),
        runCount: keyframeRunCount,
        isCloud: keyframeRuntime === 'cloud',
        estimatedCredits: keyframeCheck?.estimatedCredits || null,
        hasPriceMetadata: Boolean(keyframeCheck?.hasPriceMetadata),
      })
    }

    yoloSelectedVideoWorkflowIds.forEach((videoWorkflowId, index) => {
      const normalized = String(videoWorkflowId || '').trim()
      if (!normalized) return
      const videoCheck = yoloDependencyPanel.byWorkflow?.[normalized] || null
      const videoRuntime = getWorkflowHardwareInfo(normalized)?.runtime || ''
      rows.push({
        id: `video:${normalized}:${index}`,
        stageLabel: yoloSelectedVideoWorkflowIds.length > 1 ? `Video ${index + 1}` : 'Video',
        workflowId: normalized,
        workflowLabel: getWorkflowDisplayLabel(normalized),
        runCount: yoloQueueVariants.length,
        isCloud: videoRuntime === 'cloud',
        estimatedCredits: videoCheck?.estimatedCredits || null,
        hasPriceMetadata: Boolean(videoCheck?.hasPriceMetadata),
      })
    })
    return rows
  }, [
    yoloDependencyPanel.byWorkflow,
    yoloQueueVariants.length,
    yoloSelectedVideoWorkflowIds,
    yoloStoryboardWorkflowId,
  ])
  const yoloCloudCreditProjection = useMemo(() => {
    let minTotal = 0
    let maxTotal = 0
    let hasAnyCloudRows = false
    let hasKnownCloudEstimates = false
    let hasUnknownCloudEstimates = false

    for (const row of yoloCloudCreditRows) {
      if (!row?.isCloud) continue
      hasAnyCloudRows = true
      const estimate = row?.estimatedCredits
      const runCount = Math.max(0, Number(row?.runCount) || 0)
      const min = Number(estimate?.min)
      const max = Number(estimate?.max)
      if (!Number.isFinite(min) || !Number.isFinite(max)) {
        hasUnknownCloudEstimates = true
        continue
      }
      hasKnownCloudEstimates = true
      minTotal += min * runCount
      maxTotal += max * runCount
    }

    return {
      hasAnyCloudRows,
      hasKnownCloudEstimates,
      hasUnknownCloudEstimates,
      minTotal,
      maxTotal,
    }
  }, [yoloCloudCreditRows])
  const yoloSubTabMeta = useMemo(
    () => DIRECTOR_SUBTABS.find((tab) => tab.id === directorSubTab) || DIRECTOR_SUBTABS[0],
    [directorSubTab]
  )
  const yoloSubTabHelperText = yoloSubTabMeta?.helper || ''
  const yoloSubTabTitle = yoloSubTabMeta?.label || ''
  const isYoloStillsStep = directorSubTab === 'scene-shot'
  const isYoloVideoStep = directorSubTab === 'video-pass'
  const yoloSceneStats = useMemo(() => {
    const stats = new Map()
    for (const scene of yoloActivePlan || []) {
      stats.set(scene.id, {
        shotCount: Array.isArray(scene?.shots) ? scene.shots.length : 0,
        variantCount: 0,
        readyCount: 0,
      })
    }
    for (const variant of yoloQueueVariants || []) {
      const id = variant?.sceneId
      if (!id) continue
      const current = stats.get(id) || { shotCount: 0, variantCount: 0, readyCount: 0 }
      current.variantCount += 1
      if (yoloStoryboardAssetMap.has(variant.key)) current.readyCount += 1
      stats.set(id, current)
    }
    return stats
  }, [yoloActivePlan, yoloQueueVariants, yoloStoryboardAssetMap])
  const [selectedYoloSceneId, setSelectedYoloSceneId] = useState(null)
  useEffect(() => {
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      if (selectedYoloSceneId !== null) setSelectedYoloSceneId(null)
      return
    }
    const hasSelection = yoloActivePlan.some((scene) => scene.id === selectedYoloSceneId)
    if (!hasSelection) {
      setSelectedYoloSceneId(yoloActivePlan[0].id)
    }
  }, [selectedYoloSceneId, yoloActivePlan])
  const selectedYoloSceneIndex = useMemo(
    () => yoloActivePlan.findIndex((scene) => scene.id === selectedYoloSceneId),
    [selectedYoloSceneId, yoloActivePlan]
  )
  const selectedYoloScene = useMemo(
    () => (selectedYoloSceneIndex >= 0 ? yoloActivePlan[selectedYoloSceneIndex] : null),
    [selectedYoloSceneIndex, yoloActivePlan]
  )
  useEffect(() => {
    if (generationMode !== 'yolo') return
    if ((directorSubTab === 'scene-shot' || directorSubTab === 'video-pass') && !yoloCanEditScenes) {
      setDirectorSubTab('plan-script')
    }
  }, [directorSubTab, generationMode, yoloCanEditScenes])
  const assetNameById = useMemo(() => {
    const map = new Map()
    for (const asset of assets || []) {
      if (asset?.id) map.set(asset.id, asset.name || String(asset.id))
    }
    return map
  }, [assets])

  const queuedJobs = useMemo(
    () => generationQueue.filter(j => j.status === 'queued'),
    [generationQueue]
  )
  const activeJobs = useMemo(
    () => generationQueue.filter(j => ACTIVE_JOB_STATUSES.includes(j.status)),
    [generationQueue]
  )
  const hasJobs = generationQueue.length > 0
  const queuedCount = queuedJobs.length
  const activeCount = activeJobs.length

  useEffect(() => {
    if (!imageResolutionControlVisible) return
    const hasMatchingPreset = imageResolutionOptions.some((option) => (
      option.width === imageResolution.width && option.height === imageResolution.height
    ))
    if (!hasMatchingPreset && imageResolutionOptions[0]) {
      setImageResolution({
        width: imageResolutionOptions[0].width,
        height: imageResolutionOptions[0].height,
      })
    }
  }, [imageResolution, imageResolutionControlVisible, imageResolutionOptions])

  // Calculate aspect ratio mismatch warning (only for workflows that use an input image)
  const aspectRatioWarning = useMemo(() => {
    if (!currentWorkflow?.needsImage) return null
    if (!selectedAsset || !selectedAsset.settings) return null
    
    const inputWidth = selectedAsset.settings.width || selectedAsset.width
    const inputHeight = selectedAsset.settings.height || selectedAsset.height
    
    if (!inputWidth || !inputHeight) return null
    
    const inputAspect = inputWidth / inputHeight
    const outputAspect = currentOutputResolution.width / currentOutputResolution.height
    const aspectDiff = Math.abs(inputAspect - outputAspect)
    
    // Warn if aspect ratio differs by more than 5%
    if (aspectDiff > 0.05) {
      const inputLabel = inputAspect > 1 ? 'landscape' : inputAspect < 1 ? 'portrait' : 'square'
      const outputLabel = outputAspect > 1 ? 'landscape' : outputAspect < 1 ? 'portrait' : 'square'
      
      return {
        inputAspect: inputAspect.toFixed(2),
        outputAspect: outputAspect.toFixed(2),
        inputLabel,
        outputLabel,
        inputResolution: `${inputWidth}x${inputHeight}`,
        outputResolution: `${currentOutputResolution.width}x${currentOutputResolution.height}`,
      }
    }
    
    return null
  }, [currentOutputResolution, currentWorkflow?.needsImage, selectedAsset])

  // ============================================
  // Generation queue + handler
  // ============================================
  const updateJob = useCallback((jobId, updater) => {
    setGenerationQueue(prev => prev.map(job => {
      if (job.id !== jobId) return job
      const updates = typeof updater === 'function' ? updater(job) : updater
      const next = { ...job, ...updates }
      const statusChanged = updates && Object.prototype.hasOwnProperty.call(updates, 'status') && updates.status !== job.status
      if (statusChanged && ACTIVE_JOB_STATUSES.includes(next.status) && !next.startedAt) {
        next.startedAt = Date.now()
      }
      if (statusChanged && (next.status === 'done' || next.status === 'error') && !next.completedAt) {
        next.completedAt = Date.now()
        const start = Number(next.startedAt || next.createdAt)
        if (Number.isFinite(start) && start > 0) {
          next.elapsedMs = Math.max(0, next.completedAt - start)
        }
      }
      return next
    }))
  }, [])

  const updateJobByPromptId = useCallback((promptId, updater) => {
    if (!promptId) return
    setGenerationQueue(prev => prev.map(job => {
      if (job.promptId !== promptId) return job
      const updates = typeof updater === 'function' ? updater(job) : updater
      const next = { ...job, ...updates }
      const statusChanged = updates && Object.prototype.hasOwnProperty.call(updates, 'status') && updates.status !== job.status
      if (statusChanged && ACTIVE_JOB_STATUSES.includes(next.status) && !next.startedAt) {
        next.startedAt = Date.now()
      }
      if (statusChanged && (next.status === 'done' || next.status === 'error') && !next.completedAt) {
        next.completedAt = Date.now()
        const start = Number(next.startedAt || next.createdAt)
        if (Number.isFinite(start) && start > 0) {
          next.elapsedMs = Math.max(0, next.completedAt - start)
        }
      }
      return next
    }))
  }, [])

  // Listen for ComfyUI progress events and map to jobs
  useEffect(() => {
    const handleProgress = (data) => {
      if (!data?.promptId) return
      const percent = data.max > 0 ? Math.round((data.value / data.max) * 100) : 0
      updateJobByPromptId(data.promptId, (job) => {
        if (job.status === 'done' || job.status === 'error') return job
        return {
          ...job,
          status: job.status === 'queued' ? 'running' : job.status,
          progress: Math.min(99, Math.max(job.progress || 0, percent))
        }
      })
    }

    const handleExecuting = (data) => {
      if (!data?.promptId) return
      updateJobByPromptId(data.promptId, { node: data.node })
    }

    const handleComplete = (data) => {
      if (!data?.promptId) return
      updateJobByPromptId(data.promptId, (job) => ({
        ...job,
        progress: Math.max(job.progress || 0, 100)
      }))
    }

    comfyui.on('progress', handleProgress)
    comfyui.on('executing', handleExecuting)
    comfyui.on('complete', handleComplete)

    return () => {
      comfyui.off('progress', handleProgress)
      comfyui.off('executing', handleExecuting)
      comfyui.off('complete', handleComplete)
    }
  }, [updateJobByPromptId])

  // ComfyUI activity log (executing, complete, status, errors) for troubleshooting
  const progressPercentRef = useRef({})
  useEffect(() => {
    const handleProgress = (data) => {
      if (!data?.promptId) return
      const pct = data.max > 0 ? Math.round((data.value / data.max) * 100) : 0
      const key = data.promptId
      const last = progressPercentRef.current[key]
      if (last === undefined || pct - last >= 10 || pct === 100) {
        progressPercentRef.current[key] = pct
        addComfyLog('progress', `Prompt ${String(data.promptId).slice(0, 8)}… ${pct}%`)
      }
    }
    const handleExecuting = (data) => {
      if (!data?.promptId) return
      addComfyLog('exec', data.node !== undefined ? `Executing node ${data.node}` : `Executing prompt ${String(data.promptId).slice(0, 8)}…`)
    }
    const handleExecuted = (data) => {
      if (data?.node !== undefined) addComfyLog('exec', `Executed node ${data.node}`)
    }
    const handleComplete = (data) => {
      if (data?.promptId) addComfyLog('ok', `Complete prompt ${String(data.promptId).slice(0, 8)}…`)
    }
    const handleStatus = (data) => {
      if (data?.execution_info?.queue_remaining !== undefined) {
        addComfyLog('status', `Queue: ${data.execution_info.queue_remaining} remaining`)
      }
    }
    comfyui.on('progress', handleProgress)
    comfyui.on('executing', handleExecuting)
    comfyui.on('executed', handleExecuted)
    comfyui.on('complete', handleComplete)
    comfyui.on('status', handleStatus)
    return () => {
      comfyui.off('progress', handleProgress)
      comfyui.off('executing', handleExecuting)
      comfyui.off('executed', handleExecuted)
      comfyui.off('complete', handleComplete)
      comfyui.off('status', handleStatus)
    }
  }, [addComfyLog])
  useEffect(() => {
    if (comfyLogExpanded && comfyLogEndRef.current) comfyLogEndRef.current.scrollIntoView({ behavior: 'smooth' })
  }, [comfyLogExpanded, comfyLogLines])

  const openStoryboardPdfPreview = useCallback((pdfUrl) => {
    if (!pdfUrl || typeof window === 'undefined') return
    try {
      window.open(pdfUrl, '_blank', 'noopener,noreferrer')
    } catch (_) {
      // Ignore popup/open failures.
    }
  }, [])

  const exportStoryboardPdfBatch = useCallback(async (batch) => {
    if (!batch || !currentProjectHandle) return null
    const items = Array.isArray(batch.items) ? batch.items : []
    if (items.length === 0) return null

    const sortedItems = [...items].sort((a, b) => {
      const sequenceDiff = (Number(a.sequence) || 0) - (Number(b.sequence) || 0)
      if (sequenceDiff !== 0) return sequenceDiff
      return (Number(a.itemIndex) || 0) - (Number(b.itemIndex) || 0)
    })

    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter', compress: true })
    const pageWidth = doc.internal.pageSize.getWidth()
    const pageHeight = doc.internal.pageSize.getHeight()
    const margin = 32
    const headerHeight = 52
    const colGap = 18
    // Landscape layout tuned for 6 keyframe images per page (3 columns x 2 rows).
    const rowGap = 12
    const columns = 3
    const cardWidth = (pageWidth - (margin * 2) - (colGap * (columns - 1))) / columns
    const imageHeight = Math.round(cardWidth * (9 / 16))
    const labelHeight = 14
    const promptHeight = 36
    const cardHeight = imageHeight + labelHeight + promptHeight + 10
    const maxPromptLines = 3
    // Render each keyframe image at higher raster DPI to avoid pixelation in the PDF.
    const pdfRasterScale = Math.max(2, Math.min(5, 220 / 72))

    const loadImage = (src) => new Promise((resolve, reject) => {
      const img = new window.Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = src
    })

    const drawPageHeader = (pageNumber) => {
      // Reset header text color each page so later card styling doesn't tint headers.
      doc.setTextColor(0, 0, 0)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(14)
      const projectName = String(currentProject?.name || '').trim()
      doc.text(
        projectName || `Storyboard ${batch.modeLabel || 'Ad'}`,
        margin,
        margin + 14
      )
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      const subtitle = projectName
        ? `${batch.modeLabel || 'Ad'} storyboard`
        : `Generated ${new Date(batch.createdAt || Date.now()).toLocaleString()}`
      doc.text(subtitle, margin, margin + 28)
      doc.text(`Page ${pageNumber}`, margin, margin + 40)
      doc.setDrawColor(0, 0, 0)
      doc.line(margin, margin + 46, pageWidth - margin, margin + 46)
    }

    let pageNumber = 1
    let row = 0
    let col = 0
    let cursorY = margin + headerHeight
    drawPageHeader(pageNumber)

    for (let index = 0; index < sortedItems.length; index += 1) {
      const item = sortedItems[index]

      if (cursorY + cardHeight > pageHeight - margin) {
        doc.addPage()
        pageNumber += 1
        row = 0
        col = 0
        cursorY = margin + headerHeight
        drawPageHeader(pageNumber)
      }

      const cardX = margin + (col * (cardWidth + colGap))
      const cardY = cursorY
      const imageX = cardX + 1
      const imageY = cardY + 1
      const imageW = cardWidth - 2
      const imageH = imageHeight

      doc.setDrawColor(90, 90, 90)
      doc.setFillColor(20, 20, 20)
      doc.rect(cardX, cardY, cardWidth, imageHeight + labelHeight + promptHeight + 6, 'FD')

      let imagePlaced = false
      if (item?.url) {
        try {
          const img = await loadImage(item.url)
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(2, Math.floor(imageW * pdfRasterScale))
          canvas.height = Math.max(2, Math.floor(imageH * pdfRasterScale))
          const ctx = canvas.getContext('2d')
          if (ctx) {
            ctx.fillStyle = '#111111'
            ctx.fillRect(0, 0, canvas.width, canvas.height)
            ctx.imageSmoothingEnabled = true
            ctx.imageSmoothingQuality = 'high'
            const scale = Math.min(canvas.width / Math.max(1, img.width), canvas.height / Math.max(1, img.height))
            const drawW = Math.max(1, Math.round(img.width * scale))
            const drawH = Math.max(1, Math.round(img.height * scale))
            const drawX = Math.floor((canvas.width - drawW) / 2)
            const drawY = Math.floor((canvas.height - drawH) / 2)
            ctx.drawImage(img, drawX, drawY, drawW, drawH)
            const dataUrl = canvas.toDataURL('image/png')
            doc.addImage(dataUrl, 'PNG', imageX, imageY, imageW, imageH)
            imagePlaced = true
          }
        } catch (_) {
          imagePlaced = false
        }
      }

      if (!imagePlaced) {
        doc.setDrawColor(120, 120, 120)
        doc.rect(imageX, imageY, imageW, imageH)
        doc.setFont('helvetica', 'italic')
        doc.setFontSize(8)
        doc.setTextColor(180, 180, 180)
        doc.text('Image unavailable', imageX + 8, imageY + 14)
      }

      const labelText = String(item?.shotId || item?.sceneId || '').trim().toLowerCase() || `shot_${index + 1}`
      doc.setTextColor(220, 220, 220)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.text(labelText, cardX + 4, cardY + imageHeight + 11)

      const promptText = String(item?.prompt || '').replace(/\s+/g, ' ').trim() || '(no prompt saved)'
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.setTextColor(205, 205, 205)
      const wrapped = doc.splitTextToSize(promptText, cardWidth - 8)
      const lines = wrapped.slice(0, maxPromptLines)
      doc.text(lines, cardX + 4, cardY + imageHeight + labelHeight + 10)

      col += 1
      if (col >= columns) {
        col = 0
        row += 1
        cursorY = margin + headerHeight + (row * (cardHeight + rowGap))
      }
    }

    const pdfBlob = doc.output('blob')
    const labelToken = slugifyNameToken(
      stripFileExtension(batch.directorLabel || ''),
      { fallback: 'keyframes', maxLength: 28 }
    )
    const dateStamp = new Date(batch.createdAt || Date.now())
      .toISOString()
      .replace(/[:.]/g, '-')
    const fileName = `director_${batch.modeKey || 'ad'}_${labelToken}_keyframes_${dateStamp}.pdf`
    const file = new File([pdfBlob], fileName, { type: 'application/pdf' })
    const imported = await importAsset(currentProjectHandle, file, 'images')

    let pdfUrl = null
    try {
      if (imported?.path) {
        pdfUrl = await getProjectFileUrl(currentProjectHandle, imported.path)
      }
    } catch (_) {
      pdfUrl = null
    }
    if (!pdfUrl) {
      pdfUrl = URL.createObjectURL(pdfBlob)
    }

    return {
      fileName,
      relativePath: imported?.path || '',
      url: pdfUrl,
      frameCount: sortedItems.length,
    }
  }, [currentProject?.name, currentProjectHandle])

  const finalizeStoryboardPdfBatchForJob = useCallback(async () => {
    // Automatic keyframe PDF export is disabled.
    // Users now explicitly generate PDFs with the "Create Storyboard PDF" button.
  }, [])

  const enqueueJob = useCallback((job) => {
    setGenerationQueue(prev => [...prev, job])
  }, [])

  const queuePeopleWizardJob = useCallback((overrides = {}) => {
    const workflowId = String(overrides.workflowId || 'z-image-turbo').trim()
    const peopleWizard = overrides.peopleWizard || null
    const inputAssetId = overrides.inputAssetId || null
    const referenceAssetId1 = overrides.referenceAssetId1 || null
    const referenceAssetId2 = overrides.referenceAssetId2 || null
    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const seedValue = Number.isFinite(Number(overrides.seed)) ? Number(overrides.seed) : Number(seed) || Math.floor(Math.random() * 1000000000)
    const resolutionValue = overrides.resolution || imageResolution
    const assetPrefix = String(peopleWizard?.assetPrefix || overrides.assetPrefix || '').trim()
    const imageAssetLookup = (assetId) => (assetId ? snapshotGenerationAsset(assets.find((asset) => asset?.id === assetId) || null) : null)
    const job = {
      id: jobId,
      createdAt: Date.now(),
      category: 'image',
      workflowId,
      workflowLabel: String(overrides.workflowLabel || getWorkflowDisplayLabel(workflowId) || workflowId || 'People Wizard').trim(),
      needsImage: Boolean(overrides.needsImage ?? !['z-image-turbo', FLUX2_KLEIN_WORKFLOW_ID].includes(workflowId)),
      inputAssetType: ['z-image-turbo', FLUX2_KLEIN_WORKFLOW_ID].includes(workflowId) ? null : 'image',
      prompt: String(overrides.prompt || '').trim(),
      negativePrompt: String(overrides.negativePrompt || '').trim(),
      tags: [],
      seed: seedValue,
      duration: 0,
      fps: 0,
      interpolationMultiplier: 4,
      enableFpsMultiplier: false,
      resolution: resolutionValue,
      wanQualityPreset: 'balanced',
      editSteps: editSteps,
      editCfg: editCfg,
      musicTags: '',
      lyrics: '',
      musicDuration: 0,
      bpm: 0,
      keyscale: '',
      inputAssetId,
      inputAssetName: inputAssetId ? (assets.find((asset) => asset?.id === inputAssetId)?.name || '') : '',
      audioAssetId: null,
      audioAssetName: '',
      assetFieldIds: {},
      inputFromTimelineFrame: false,
      referenceAssetId1,
      referenceAssetId2,
      peopleWizard: {
        ...(peopleWizard || {}),
        assetPrefix,
      },
      frameTime: 0,
      status: 'queued',
      progress: 0,
      promptId: null,
      node: null,
      error: null,
      originProject: currentProjectHandle ? {
        handle: currentProjectHandle,
        name: currentProject?.name || '',
        path: typeof currentProjectHandle === 'string' ? currentProjectHandle : null,
        created: currentProject?.created || null,
      } : null,
      sourceAssets: {
        input: imageAssetLookup(inputAssetId),
        reference1: imageAssetLookup(referenceAssetId1),
        reference2: imageAssetLookup(referenceAssetId2),
        audio: null,
        assetFields: {},
      },
    }
    enqueueJob(job)
    return job
  }, [
    assets,
    currentProject,
    currentProjectHandle,
    editCfg,
    editSteps,
    enqueueJob,
    imageResolution,
    seed,
  ])

  const buildPeopleWizardAssetName = useCallback((prefix, suffix, fallbackName) => {
    const base = slugifyNameToken(prefix || '', { fallback: '', maxLength: 48 })
    if (!base) return fallbackName || ''
    const safeSuffix = String(suffix || '').trim()
    return safeSuffix ? `${base}_${safeSuffix}` : base
  }, [])

  const inferPeopleWizardAssetPrefix = useCallback((asset, fallbackValue = '') => {
    const metadataPrefix = slugifyNameToken(asset?.peopleWizard?.assetPrefix || '', { fallback: '', maxLength: 48 })
    if (metadataPrefix) return metadataPrefix
    const rawName = String(asset?.name || '').trim()
    if (!rawName) return slugifyNameToken(fallbackValue || '', { fallback: '', maxLength: 48 })
    const baseName = rawName
      .replace(/\.[a-z0-9]{1,8}$/i, '')
      .replace(/_I\d+$/i, '')
      .replace(/_(image|sheet)$/i, '')
    return slugifyNameToken(baseName || fallbackValue || '', { fallback: '', maxLength: 48 })
  }, [])

  const requestConfirm = useCallback(({
    title = 'Confirm action',
    message = '',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    tone = 'danger',
  }) => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(false)
      confirmResolverRef.current = null
    }
    return new Promise((resolve) => {
      confirmResolverRef.current = resolve
      setConfirmDialog({ title, message, confirmLabel, cancelLabel, tone })
    })
  }, [])

  const resolveConfirmDialog = useCallback((accepted) => {
    setConfirmDialog(null)
    const resolve = confirmResolverRef.current
    confirmResolverRef.current = null
    if (resolve) resolve(Boolean(accepted))
  }, [])

  useEffect(() => () => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(false)
      confirmResolverRef.current = null
    }
  }, [])

  const confirmLargeQueueBatch = useCallback(async (jobCount, label) => {
    if (jobCount <= YOLO_QUEUE_CONFIRM_THRESHOLD) return true
    return requestConfirm({
      title: 'Large queue batch',
      message: `You are about to queue ${jobCount} ${label} jobs.\n\nTip: use smaller shot/angle/take counts for quicker test batches.`,
      confirmLabel: 'Queue jobs',
      cancelLabel: 'Cancel',
      tone: 'primary',
    })
  }, [requestConfirm])

  const handleInstallYoloMusicCustomKeyframeBridge = useCallback(async () => {
    const bridge = typeof window !== 'undefined' ? window.electronAPI?.comfyBridge : null
    if (!bridge?.install) {
      const unavailable = normalizeComfyStudioBridgeStatus({
        state: 'unavailable',
        installed: false,
        message: 'Velorn Bridge is only available in the desktop app.',
      })
      setYoloMusicCustomKeyframeBridgeStatus(unavailable)
      addComfyLog('warning', unavailable.message)
      return unavailable
    }

    setYoloMusicCustomKeyframeBridgeBusy(true)
    try {
      const result = await bridge.install()
      const status = normalizeComfyStudioBridgeStatus(result)
      setYoloMusicCustomKeyframeBridgeStatus(status)

      if (!result?.success) {
        addComfyLog('error', status.message || status.error || 'Could not install the Velorn Bridge.')
        return status
      }

      addComfyLog('ok', status.message)
      if (!result?.restartRequired) return status

      const restartNow = await requestConfirm({
        title: 'Restart ComfyUI now?',
        message: 'The Velorn Bridge is installed. Restart ComfyUI now to load the Send to Velorn button.\n\nIf this ComfyUI session was started outside Velorn, restart it manually and then re-check the bridge.',
        confirmLabel: 'Restart ComfyUI',
        cancelLabel: 'Later',
        tone: 'primary',
      })
      if (!restartNow) return status

      const snapshot = isComfyLauncherAvailable() ? getComfyLauncherSnapshot() : null
      const ownsRunning = Boolean(snapshot
        && snapshot.ownership === 'ours'
        && (snapshot.state === 'running' || snapshot.state === 'starting'))
      const canStart = Boolean(snapshot
        && (snapshot.state === 'idle' || snapshot.state === 'stopped' || snapshot.state === 'crashed')
        && snapshot.launcherScript)

      if (!ownsRunning && !canStart) {
        addComfyLog('warning', 'Bridge installed. Restart ComfyUI manually, then click Re-check in the custom workflow panel.')
        return status
      }

      addComfyLog('status', ownsRunning ? 'Restarting ComfyUI for the bridge...' : 'Starting ComfyUI for the bridge...')
      const actionResult = ownsRunning ? await restartComfyLauncher() : await startComfyLauncher()
      if (actionResult?.success === false) {
        addComfyLog('error', `Could not ${ownsRunning ? 'restart' : 'start'} ComfyUI: ${actionResult?.error || 'unknown error.'}`)
        return status
      }

      const wait = await waitForComfyLauncherState(['running', 'external'], { timeoutMs: 180_000 })
      if (wait.timedOut) {
        addComfyLog('warning', 'Bridge installed, but ComfyUI did not report ready within 3 minutes. Check the launcher log, then Re-check.')
        return status
      }

      addComfyLog('ok', wait.state?.state === 'running'
        ? 'ComfyUI restarted. The bridge button should appear after the embedded tab reloads.'
        : 'ComfyUI is running externally. Reload or restart it manually if the bridge button is not visible.')
      await recheckConnection?.()
      await handleCheckYoloMusicCustomKeyframeBridge({ silent: true })
      return status
    } catch (error) {
      const next = normalizeComfyStudioBridgeStatus({
        state: 'unavailable',
        installed: false,
        error: error?.message || 'Could not install the Velorn Bridge.',
      })
      setYoloMusicCustomKeyframeBridgeStatus(next)
      addComfyLog('error', next.message)
      return next
    } finally {
      setYoloMusicCustomKeyframeBridgeBusy(false)
    }
  }, [addComfyLog, handleCheckYoloMusicCustomKeyframeBridge, recheckConnection, requestConfirm])

  const getExistingYoloStageKeys = useCallback((stage) => {
    const keys = new Set()
    const modeMatches = (mode) => (
      yoloModeKey === 'music'
        ? mode === 'music'
        : mode !== 'music'
    )
    const addYoloKeys = (yolo) => {
      if (!yolo || yolo.stage !== stage || !modeMatches(yolo.mode)) return
      const key = String(yolo.key || '').trim()
      if (key) keys.add(key)
      if (stage === 'video') {
        const variantKey = String(yolo.variantKey || '').trim()
        const workflowId = String(yolo.workflowId || '').trim()
        if (variantKey && workflowId) keys.add(`${variantKey}::${workflowId}`)
        if (variantKey && !workflowId) keys.add(variantKey)
      }
    }

    for (const job of generationQueue || []) {
      if (job?.status === 'error') continue
      addYoloKeys(job?.yolo)
    }

    for (const asset of assets || []) {
      if (stage === 'storyboard' && asset?.type !== 'image') continue
      if (stage === 'video' && asset?.type !== 'video') continue
      addYoloKeys(asset?.yolo)
    }

    return keys
  }, [assets, generationQueue, yoloModeKey])

  const handleClearGenerationQueue = useCallback(async () => {
    if (generationQueue.length === 0) return
    const hasActiveJobs = generationQueue.some((job) => ACTIVE_JOB_STATUSES.includes(job.status))
    const confirmed = await requestConfirm({
      title: 'Clear queue?',
      message: hasActiveJobs
        ? `Clear ${generationQueue.length} jobs and interrupt the active generation?`
        : `Clear ${generationQueue.length} queued/completed jobs from this session?`,
      confirmLabel: 'Clear queue',
      cancelLabel: 'Keep queue',
      tone: 'danger',
    })
    if (!confirmed) return

    if (hasActiveJobs) {
      try {
        await comfyui.interrupt()
      } catch (_) {
        // ignore interrupt failure; queue reset still proceeds
      }
    }

    setGenerationQueue([])
    setActiveJobId(null)
    processingRef.current = false
    startedJobIdsRef.current.clear()
    storyboardPdfBatchesRef.current.clear()
    queuePausedRef.current = false
    consecutiveRapidFailsRef.current = 0
    setFormError(null)
    addComfyLog('status', 'Generation queue cleared')
  }, [addComfyLog, generationQueue, requestConfirm])

  const handleResumeQueue = useCallback(() => {
    const pausedIds = queueRef.current
      .filter((job) => job.status === 'paused')
      .map((job) => job.id)
    for (const jobId of pausedIds) {
      startedJobIdsRef.current.delete(jobId)
    }
    queuePausedRef.current = false
    consecutiveRapidFailsRef.current = 0
    setGenerationQueue(prev => prev.map(j =>
      j.status === 'paused' ? { ...j, status: 'queued' } : j
    ))
    addComfyLog('status', 'Queue resumed')
  }, [addComfyLog])

  const handleRequeueFailedJob = useCallback((failedJob) => {
    if (!failedJob || failedJob.status !== 'error') return
    const retryCount = (Number(failedJob.retryCount) || 0) + 1
    startedJobIdsRef.current.delete(failedJob.id)
    setGenerationQueue(prev => prev.map((job) => {
      if (job.id !== failedJob.id) return job
      return {
        ...job,
        status: 'queued',
        progress: 0,
        error: undefined,
        node: undefined,
        promptId: undefined,
        resultAssetIds: undefined,
        restoredFromLedger: undefined,
        isCombiningAngles: undefined,
        combineError: undefined,
        retryCount,
        retryOfJobId: failedJob.retryOfJobId || failedJob.id,
      }
    }))
    addComfyLog('status', `Retrying failed job: ${failedJob.workflowLabel || failedJob.workflowId || failedJob.id}`)
  }, [addComfyLog])

  const createQueuedJob = useCallback((overrides = {}) => {
    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const assetFieldIds = {}
    const customGenerateEndpoints = workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
      ? customGenerateImageValidation.endpoints
      : workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID
        ? customGenerateVideoValidation.endpoints
        : null
    const customGenerateAssetEndpointMap = {
      customInputImage: ['inputImage'],
      customAudioAsset: ['inputAudio'],
    }
    for (const field of selectedWorkflowManifest?.fields || []) {
      if (field?.type !== 'assetSelect' || field.id === 'audioAsset') continue
      if (customGenerateEndpoints) {
        const endpointKeys = customGenerateAssetEndpointMap[field.id] || []
        if (endpointKeys.length > 0 && !endpointKeys.some((key) => Boolean(customGenerateEndpoints[key]))) {
          continue
        }
      }
      const assetId = selectedAssetFields[field.id]?.id || selectedAssetFieldIds[field.id] || null
      if (assetId) assetFieldIds[field.id] = assetId
    }
    const baseJob = {
      id: jobId,
      createdAt: Date.now(),
      category,
      workflowId,
      workflowLabel: selectedWorkflowManifest?.title || currentWorkflow?.label || workflowId,
      needsImage: !!(selectedWorkflowManifest?.needsImage ?? currentWorkflow?.needsImage),
      inputAssetType: selectedWorkflowManifest?.inputAssetType || primaryAssetSlot?.assetType || ((selectedWorkflowManifest?.needsImage ?? currentWorkflow?.needsImage) ? 'image' : null),
      prompt: fullPrompt,
      negativePrompt,
      tags: selectedTags,
      seed,
      duration,
      fps,
      interpolationMultiplier,
      enableFpsMultiplier,
      resolution: category === 'image' ? effectiveImageResolution : resolution,
      wanQualityPreset,
      editSteps,
      editCfg,
      musicTags,
      lyrics,
      musicDuration: selectedMusicLength.durationSeconds,
      ...(workflowId === 'music-gen-yue2' ? { musicBackend: 'yue2', musicWorkflowVersion: 1, musicLengthMode: selectedMusicLength.lengthMode } : {}),
      bpm,
      keyscale,
      inputAssetId: selectedAsset?.id || null,
      inputAssetName: selectedAsset?.name || '',
      audioAssetId: selectedWorkflowManifest?.requiresAudio ? (selectedAudioAsset?.id || null) : null,
      audioAssetName: selectedWorkflowManifest?.requiresAudio ? (selectedAudioAsset?.name || '') : '',
      audioStartSeconds: workflowId === 'ltx23-ia2v' ? (conditioningAudio?.startSeconds || 0) : 0,
      conditioningAudio,
      assetFieldIds,
      templateParameters: { ...(templateParameterValues || {}) },
      inputFromTimelineFrame: false,
      referenceAssetId1: workflowId === 'image-edit' ? referenceAssetId1 : null,
      referenceAssetId2: workflowId === 'image-edit' ? referenceAssetId2 : null,
      frameTime: frameTime || 0,
      status: 'queued',
      progress: 0,
      promptId: null,
      node: null,
      error: null,
      ...overrides,
    }

    if (baseJob.workflowId === 'music-gen-yue2' || baseJob.workflowId === 'music-gen') {
      const length = resolveMusicLength({
        backend: baseJob.workflowId === 'music-gen-yue2' ? 'yue2' : 'ace-step',
        lengthMode: baseJob.workflowId === 'music-gen-yue2' ? baseJob.musicLengthMode : undefined,
        durationSeconds: baseJob.musicDuration,
      })
      baseJob.musicLengthMode = length.lengthMode
      baseJob.musicDuration = length.durationSeconds
    }

    const findAssetSnapshot = (assetId) => {
      if (!assetId) return null
      return snapshotGenerationAsset(assets.find((asset) => asset.id === assetId))
    }
    const assetFieldSnapshots = Object.fromEntries(
      Object.entries(baseJob.assetFieldIds || {})
        .map(([fieldId, assetId]) => [fieldId, findAssetSnapshot(assetId)])
        .filter(([, asset]) => Boolean(asset))
    )

    return {
      ...baseJob,
      // Freeze the reviewed picture with the job. A later staged shot must not
      // replace the input of an earlier job waiting in the queue.
      timelineFrameFile: baseJob.inputFromTimelineFrame ? useFrameForAIStore.getState().frame?.file || null : null,
      originProject: currentProjectHandle ? {
        handle: currentProjectHandle,
        name: currentProject?.name || '',
        path: typeof currentProjectHandle === 'string' ? currentProjectHandle : null,
        created: currentProject?.created || null,
      } : null,
      sourceAssets: {
        input: findAssetSnapshot(baseJob.inputAssetId),
        reference1: findAssetSnapshot(baseJob.referenceAssetId1),
        reference2: findAssetSnapshot(baseJob.referenceAssetId2),
        place: findAssetSnapshot(baseJob.placeAssetId),
        audio: findAssetSnapshot(baseJob.musicAudioAssetId || baseJob.audioAssetId),
        assetFields: assetFieldSnapshots,
      },
    }
  }, [
    assets,
    bpm,
    category,
    currentProject?.created,
    currentProject?.name,
    currentProjectHandle,
    currentWorkflow?.label,
    currentWorkflow?.needsImage,
    customGenerateImageValidation,
    customGenerateVideoValidation,
    duration,
    editCfg,
    editSteps,
    enableFpsMultiplier,
    effectiveImageResolution,
    fps,
    frameTime,
    fullPrompt,
    imageResolution,
    interpolationMultiplier,
    keyscale,
    lyrics,
    musicDuration,
    selectedMusicLength.lengthMode,
    selectedMusicLength.durationSeconds,
    musicTags,
    negativePrompt,
    primaryAssetSlot?.assetType,
    referenceAssetId1,
    referenceAssetId2,
    resolution,
    selectedAssetNativeResolution,
    seed,
    selectedAsset?.id,
    selectedAsset?.name,
    selectedAssetFieldIds,
    selectedAssetFields,
    selectedAudioAsset?.id,
    selectedAudioAsset?.name,
    conditioningAudio,
    seedreamUsesInputResolution,
    selectedTags,
    selectedWorkflowManifest?.requiresAudio,
    selectedWorkflowManifest?.inputAssetType,
    selectedWorkflowManifest?.needsImage,
    selectedWorkflowManifest?.fields,
    selectedWorkflowManifest?.title,
    templateParameterValues,
    wanQualityPreset,
    workflowId,
  ])

  const handleQueueShortFilmVoices = useCallback(async (payload = {}) => {
    const {
      dialogueLines = [],
      characters = [],
      title = 'Short Film',
      voiceWorkflow = 'text_to_speech',
    } = payload || {}

    if (voiceWorkflow !== 'text_to_speech') {
      const message = 'Only Text to Speech is wired right now. Text to Dialogue and Speech to Speech can be added after this first voice pass.'
      setFormError(message)
      return { queued: 0, skipped: 0, message }
    }

    const lines = (Array.isArray(dialogueLines) ? dialogueLines : [])
      .map((line, index) => ({
        ...line,
        index,
        text: String(line?.text || '').trim(),
        slug: String(line?.slug || '').trim(),
        speaker: String(line?.speaker || '').trim() || 'Character',
        id: String(line?.id || `dialogue-${index + 1}`),
      }))
      .filter((line) => line.text)

    if (lines.length === 0) {
      const message = 'No dialogue lines found yet. Add CHARACTER: line dialogue in the script, then queue voices.'
      setFormError(message)
      return { queued: 0, skipped: 0, message }
    }

    if (!isConnected) {
      const message = 'ComfyUI is not connected yet. Start ComfyUI, then queue voices.'
      setFormError(message)
      return { queued: 0, skipped: 0, message }
    }

    const depsOk = await validateDependenciesForQueue(
      [ELEVENLABS_TTS_WORKFLOW_ID],
      'short film voices'
    )
    if (!depsOk) {
      return { queued: 0, skipped: 0, message: 'Voice queue blocked by missing ElevenLabs workflow requirements.' }
    }

    const characterBySlug = new Map()
    for (const character of Array.isArray(characters) ? characters : []) {
      if (character?.slug) characterBySlug.set(String(character.slug), character)
    }

    const activeLineIds = new Set(
      generationQueue
        .filter((job) => (
          job?.workflowId === ELEVENLABS_TTS_WORKFLOW_ID &&
          NON_TERMINAL_JOB_STATUSES.includes(job.status) &&
          (!job?.shortFilm?.title || job.shortFilm.title === title) &&
          job?.shortFilm?.dialogueId
        ))
        .map((job) => String(job.shortFilm.dialogueId))
    )

    let skipped = 0
    const titleToken = slugifyNameToken(title, { fallback: 'short_film', maxLength: 24 })
    const jobs = []
    lines.forEach((line) => {
      if (activeLineIds.has(line.id)) {
        skipped += 1
        return
      }

      const character = characterBySlug.get(line.slug) || null
      const voicePreset = String(character?.voicePreset || '').trim() || 'Roger (male, american)'
      const speakerToken = slugifyNameToken(line.speaker || line.slug, { fallback: 'character', maxLength: 18 })

      jobs.push(createQueuedJob({
        category: 'audio',
        workflowId: ELEVENLABS_TTS_WORKFLOW_ID,
        workflowLabel: 'Short Film Voices (ElevenLabs)',
        needsImage: false,
        inputAssetType: null,
        inputAssetId: null,
        inputAssetName: '',
        prompt: line.text,
        musicTags: `${line.speaker}: ${line.text}`,
        duration: null,
        fps: null,
        resolution: null,
        seed: Number(seed) + line.index + 1,
        directorLabel: `${titleToken}_${speakerToken}_${line.index + 1}`,
        elevenLabsTts: {
          text: line.text,
          voice: voicePreset,
          stability: 0.5,
          model: 'eleven_multilingual_v2',
          speed: 1,
          similarityBoost: 0.75,
          useSpeakerBoost: false,
          style: 0,
          languageCode: '',
          outputFormat: 'mp3_44100_192',
        },
        shortFilm: {
          kind: 'dialogue-voice',
          title,
          dialogueId: line.id,
          lineIndex: line.index,
          speaker: line.speaker,
          slug: line.slug,
          text: line.text,
          voicePreset,
          workflow: voiceWorkflow,
        },
      }))
    })

    if (jobs.length === 0) {
      const message = skipped > 0
        ? 'Those voice lines are already queued or generating.'
        : 'No voice jobs were queued.'
      setFormError(message)
      return { queued: 0, skipped, message }
    }

    setGenerationQueue((prev) => [...prev, ...jobs])
    setFormError(null)
    const message = `Queued ${jobs.length} voice line${jobs.length === 1 ? '' : 's'}${skipped > 0 ? ` (${skipped} already active)` : ''}.`
    addComfyLog('status', `Short film voices queued: ${jobs.length} job${jobs.length === 1 ? '' : 's'}`)
    return { queued: jobs.length, skipped, message }
  }, [
    addComfyLog,
    createQueuedJob,
    generationQueue,
    isConnected,
    seed,
    validateDependenciesForQueue,
  ])

  const handleQueueShortFilmKeyframes = useCallback(async (payload = {}) => {
    const {
      shotPlan = [],
      characters = [],
      locations = [],
      title = 'Short Film',
      keyframeWorkflow = 'nano-banana-2',
      resolution: keyframeResolution = null,
    } = payload || {}

    const workflow = String(keyframeWorkflow || '').trim()
    const workflowOption = SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS.find((option) => option.id === workflow)
      || SHORT_FILM_KEYFRAME_WORKFLOW_OPTIONS[0]
    const workflowIdToUse = workflowOption.id
    const shots = (Array.isArray(shotPlan) ? shotPlan : [])
      .map((shot, index) => ({ ...shot, index }))
      .filter((shot) => String(shot?.keyframe || '').trim())

    if (shots.length === 0) {
      const message = 'No planned shots found. Refresh the shot plan before creating keyframes.'
      setFormError(message)
      return { queued: 0, skipped: 0, missing: 0, message }
    }

    if (!isConnected) {
      const message = 'ComfyUI is not connected yet. Start ComfyUI, then queue keyframes.'
      setFormError(message)
      return { queued: 0, skipped: 0, missing: 0, message }
    }

    const depsOk = await validateDependenciesForQueue(
      [workflowIdToUse],
      'short film keyframes'
    )
    if (!depsOk) {
      return { queued: 0, skipped: 0, missing: 0, message: 'Keyframe queue blocked by missing workflow requirements.' }
    }

    const characterBySlug = new Map()
    for (const character of Array.isArray(characters) ? characters : []) {
      if (character?.slug) characterBySlug.set(String(character.slug), character)
    }
    const locationBySlug = new Map()
    for (const location of Array.isArray(locations) ? locations : []) {
      if (location?.slug) locationBySlug.set(String(location.slug), location)
    }
    const assetExists = (assetId) => Boolean(assetId && assets.some((asset) => asset?.id === assetId))
    const firstExisting = (ids = []) => ids.find((assetId) => assetExists(assetId)) || ''
    const getLocationReferenceId = (location) => firstExisting([
      location?.heroAssetId,
      location?.wideAssetId,
      location?.reverseAssetId,
      location?.detailAssetId,
    ])
    const buildPrompt = ({ shot, character, location, usesQwen }) => {
      const parts = [
        'Create one cinematic keyframe still for a short film shot.',
        `Project: ${title}.`,
        shot?.scene ? `Scene: ${shot.scene}.` : '',
        shot?.title ? `Shot: ${shot.title}.` : '',
        shot?.type ? `Shot type: ${shot.type}.` : '',
        location?.name ? `Location: ${location.name}. ${location.description || ''}` : '',
        character?.name ? `Character visible: ${character.name}. ${character.visualNotes || ''}` : '',
        `Keyframe prompt: ${shot.keyframe}`,
        usesQwen
          ? 'Use the attached reference image as the visual anchor. Preserve identity, wardrobe, room geography, lighting continuity, and cinematic realism while creating the requested shot.'
          : 'Use any attached references for character identity, wardrobe, and location continuity. Make it a production-ready opening frame for image-to-video.',
        'No text overlays, captions, watermarks, logos, UI, or extra typography.',
      ]
      return parts.map((part) => String(part || '').trim()).filter(Boolean).join('\n')
    }

    const activeOrReadyShotIds = new Set()
    for (const job of generationQueue || []) {
      if (job?.shortFilm?.kind !== 'shot-keyframe') continue
      if (job.shortFilm.title && job.shortFilm.title !== title) continue
      if (job.status === 'error') continue
      if (job?.shortFilm?.shotId) activeOrReadyShotIds.add(String(job.shortFilm.shotId))
    }
    for (const asset of assets || []) {
      if (asset?.shortFilm?.title && asset.shortFilm.title !== title) continue
      if (asset?.shortFilm?.kind === 'shot-keyframe' && asset.shortFilm.shotId) {
        activeOrReadyShotIds.add(String(asset.shortFilm.shotId))
      }
    }

    let skipped = 0
    let missing = 0
    const titleToken = slugifyNameToken(title, { fallback: 'short_film', maxLength: 24 })
    const usesQwen = workflowIdToUse === 'image-edit'
    const jobs = []
    shots.forEach((shot) => {
      const shotId = String(shot?.id || `shot-${shot.index + 1}`)
      if (activeOrReadyShotIds.has(shotId)) {
        skipped += 1
        return
      }

      const character = characterBySlug.get(String(shot.characterSlug || '')) || null
      const location = locationBySlug.get(String(shot.locationSlug || '')) || null
      const characterReferenceId = assetExists(character?.referenceAssetId) ? character.referenceAssetId : ''
      const locationReferenceId = getLocationReferenceId(location)
      const primaryReferenceId = characterReferenceId || locationReferenceId

      if (usesQwen && !primaryReferenceId) {
        missing += 1
        return
      }

      const referenceIds = [characterReferenceId, locationReferenceId]
        .filter(Boolean)
        .filter((assetId, index, arr) => arr.indexOf(assetId) === index)

      const prompt = buildPrompt({ shot, character, location, usesQwen })
      const shotToken = slugifyNameToken(shot.title || shotId, { fallback: 'shot', maxLength: 18 })
      const outputResolution = {
        width: Number(keyframeResolution?.width) || resolution.width,
        height: Number(keyframeResolution?.height) || resolution.height,
      }

      jobs.push(createQueuedJob({
        category: 'image',
        workflowId: workflowIdToUse,
        workflowLabel: `Short Film Keyframes (${workflowOption.label})`,
        needsImage: usesQwen,
        inputAssetType: usesQwen ? 'image' : null,
        inputAssetId: usesQwen ? primaryReferenceId : null,
        inputAssetName: '',
        inputFromTimelineFrame: false,
        prompt,
        seed: Number(seed) + shot.index + 1,
        resolution: outputResolution,
        referenceAssetId1: usesQwen ? (referenceIds.find((assetId) => assetId !== primaryReferenceId) || null) : (referenceIds[0] || null),
        referenceAssetId2: usesQwen ? null : (referenceIds[1] || null),
        directorLabel: `${titleToken}_${shotToken}_${shot.index + 1}`,
        shortFilm: {
          kind: 'shot-keyframe',
          title,
          shotId,
          shotIndex: shot.index,
          shotTitle: shot.title || `Shot ${shot.index + 1}`,
          shotType: shot.type || '',
          locationSlug: shot.locationSlug || '',
          characterSlug: shot.characterSlug || '',
          dialogueId: shot.dialogueId || '',
          workflow: workflowIdToUse,
          sourceReferenceAssetId: usesQwen ? primaryReferenceId : '',
          characterReferenceAssetId: characterReferenceId,
          locationReferenceAssetId: locationReferenceId,
          keyframePrompt: shot.keyframe,
          motionPrompt: shot.motion || '',
        },
      }))
    })

    if (jobs.length === 0) {
      const message = missing > 0 && usesQwen
        ? `No keyframes queued. Qwen Image Edit needs a character or location reference image for each shot (${missing} missing).`
        : skipped > 0
          ? 'Those shot keyframes are already queued or ready.'
          : 'No keyframe jobs were queued.'
      setFormError(message)
      return { queued: 0, skipped, missing, message }
    }

    const confirmed = await confirmLargeQueueBatch(jobs.length, 'short-film keyframe')
    if (!confirmed) {
      const message = 'Keyframe queue cancelled.'
      setFormError(message)
      return { queued: 0, skipped, missing, message }
    }

    setGenerationQueue((prev) => [...prev, ...jobs])
    setFormError(missing > 0 ? `Queued ${jobs.length} keyframes (${missing} Qwen shots missing usable references).` : null)
    const message = `Queued ${jobs.length} keyframe${jobs.length === 1 ? '' : 's'} with ${workflowOption.label}${skipped > 0 ? ` (${skipped} already ready/active)` : ''}${missing > 0 ? ` (${missing} missing references)` : ''}.`
    addComfyLog('status', `Short film keyframes queued: ${jobs.length} job${jobs.length === 1 ? '' : 's'}`)
    return { queued: jobs.length, skipped, missing, message }
  }, [
    addComfyLog,
    assets,
    confirmLargeQueueBatch,
    createQueuedJob,
    generationQueue,
    isConnected,
    resolution.height,
    resolution.width,
    seed,
    validateDependenciesForQueue,
  ])

  const handleQueueShortFilmVideos = useCallback(async (payload = {}) => {
    const {
      shotPlan = [],
      dialogueLines = [],
      characters = [],
      locations = [],
      title = 'Short Film',
      resolution: videoResolution = null,
      fps: videoFps = 24,
      shotIds = [],
      promptOverrides = {},
      force = false,
    } = payload || {}

    const targetShotIds = new Set(
      (Array.isArray(shotIds) ? shotIds : [])
        .map((shotId) => String(shotId || '').trim())
        .filter(Boolean)
    )
    const shots = (Array.isArray(shotPlan) ? shotPlan : [])
      .map((shot, index) => ({ ...shot, index }))
      .filter((shot) => targetShotIds.size === 0 || targetShotIds.has(String(shot?.id || `shot-${shot.index + 1}`)))
      .filter((shot) => String(shot?.motion || shot?.keyframe || '').trim())

    if (shots.length === 0) {
      const message = 'No planned shots found. Refresh the shot plan before creating videos.'
      setFormError(message)
      return { queued: 0, skipped: 0, missingKeyframes: 0, missingVoices: 0, message }
    }

    if (!isConnected) {
      const message = 'ComfyUI is not connected yet. Start ComfyUI, then queue videos.'
      setFormError(message)
      return { queued: 0, skipped: 0, missingKeyframes: 0, missingVoices: 0, message }
    }

    const characterBySlug = new Map()
    for (const character of Array.isArray(characters) ? characters : []) {
      if (character?.slug) characterBySlug.set(String(character.slug), character)
    }
    const locationBySlug = new Map()
    for (const location of Array.isArray(locations) ? locations : []) {
      if (location?.slug) locationBySlug.set(String(location.slug), location)
    }
    const dialogueById = new Map()
    for (const line of Array.isArray(dialogueLines) ? dialogueLines : []) {
      if (line?.id) dialogueById.set(String(line.id), line)
    }

    const keyframeAssetByShotId = new Map()
    const voiceAssetByDialogueId = new Map()
    const activeOrReadyWorkflowIdsByShotId = new Map()
    const markActiveOrReady = (shotId, workflowId) => {
      const normalizedShotId = String(shotId || '')
      if (!normalizedShotId) return
      const normalizedWorkflowId = String(workflowId || '')
      const workflowSet = activeOrReadyWorkflowIdsByShotId.get(normalizedShotId) || new Set()
      workflowSet.add(normalizedWorkflowId)
      activeOrReadyWorkflowIdsByShotId.set(normalizedShotId, workflowSet)
    }
    const hasActiveOrReady = (shotId, workflowId) => {
      const workflowSet = activeOrReadyWorkflowIdsByShotId.get(String(shotId || ''))
      if (!workflowSet) return false
      return workflowSet.has(String(workflowId || '')) || workflowSet.has('')
    }
    for (const asset of assets || []) {
      if (asset?.shortFilm?.title && asset.shortFilm.title !== title) continue
      if (asset?.type === 'image' && asset?.shortFilm?.kind === 'shot-keyframe' && asset.shortFilm.shotId) {
        keyframeAssetByShotId.set(String(asset.shortFilm.shotId), asset)
      }
      if (asset?.type === 'audio' && asset?.shortFilm?.kind === 'dialogue-voice' && asset.shortFilm.dialogueId) {
        voiceAssetByDialogueId.set(String(asset.shortFilm.dialogueId), asset)
      }
      if (asset?.type === 'video' && asset?.shortFilm?.kind === 'shot-video' && asset.shortFilm.shotId) {
        markActiveOrReady(asset.shortFilm.shotId, asset.shortFilm.workflow)
      }
    }
    for (const job of generationQueue || []) {
      if (job?.shortFilm?.kind !== 'shot-video') continue
      if (job.shortFilm.title && job.shortFilm.title !== title) continue
      if (job.status === 'error') continue
      if (job?.shortFilm?.shotId) markActiveOrReady(job.shortFilm.shotId, job.workflowId || job.shortFilm.workflow)
    }

    const outputResolution = {
      width: Number(videoResolution?.width) || resolution.width,
      height: Number(videoResolution?.height) || resolution.height,
    }
    const numericFps = Math.max(1, Math.round(Number(videoFps) || 24))
    const titleToken = slugifyNameToken(title, { fallback: 'short_film', maxLength: 24 })

    let skipped = 0
    let missingKeyframes = 0
    let missingVoices = 0
    const jobs = []
    for (const shot of shots) {
      const shotId = String(shot?.id || `shot-${shot.index + 1}`)
      const keyframeAsset = keyframeAssetByShotId.get(shotId)
      if (!keyframeAsset) {
        missingKeyframes += 1
        continue
      }

      const dialogue = shot.dialogueId ? dialogueById.get(String(shot.dialogueId)) : null
      const voiceAsset = shot.dialogueId ? voiceAssetByDialogueId.get(String(shot.dialogueId)) : null
      if (shot.dialogueId && !voiceAsset) {
        missingVoices += 1
        continue
      }

      const character = characterBySlug.get(String(shot.characterSlug || dialogue?.slug || '')) || null
      const location = locationBySlug.get(String(shot.locationSlug || '')) || null
      const usesAudio = Boolean(voiceAsset)
      const workflowIdToUse = usesAudio ? SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID : SHORT_FILM_VIDEO_WORKFLOW_ID
      if (!force && hasActiveOrReady(shotId, workflowIdToUse)) {
        skipped += 1
        continue
      }
      const shotToken = slugifyNameToken(shot.title || shotId, { fallback: 'shot', maxLength: 18 })
      const durationSeconds = Math.max(2, Math.min(8, Number(shot.duration) || 4))
      const promptOverride = String(promptOverrides?.[shotId] || '').trim()
      const prompt = promptOverride || buildShortFilmVideoPrompt({
        title,
        shot,
        character,
        location,
        dialogue,
        usesAudio,
      })

      jobs.push(createQueuedJob({
        category: 'video',
        workflowId: workflowIdToUse,
        workflowLabel: usesAudio ? 'Short Film Videos (LTX 2.3 + Audio)' : 'Short Film Videos (LTX 2.3)',
        needsImage: true,
        inputAssetType: 'image',
        inputAssetId: keyframeAsset.id,
        inputAssetName: keyframeAsset.name || '',
        audioAssetId: usesAudio ? voiceAsset.id : null,
        audioAssetName: usesAudio ? (voiceAsset.name || '') : '',
        prompt,
        negativePrompt: 'low quality, blurry, distorted face, warped hands, changing identity, captions, subtitles, watermark, logo, text overlay',
        seed: Number(seed) + 1000 + shot.index + 1,
        duration: durationSeconds,
        fps: numericFps,
        resolution: outputResolution,
        directorLabel: `${titleToken}_${shotToken}_${shot.index + 1}`,
        shortFilm: {
          kind: 'shot-video',
          title,
          shotId,
          shotIndex: shot.index,
          shotTitle: shot.title || `Shot ${shot.index + 1}`,
          shotType: shot.type || '',
          locationSlug: shot.locationSlug || '',
          characterSlug: shot.characterSlug || dialogue?.slug || '',
          dialogueId: shot.dialogueId || '',
          dialogueText: dialogue?.text || '',
          workflow: workflowIdToUse,
          promptFormat: usesAudio ? 'ltx23-structured-speech' : 'plain-motion',
          customPrompt: Boolean(promptOverride),
          keyframeAssetId: keyframeAsset.id,
          voiceAssetId: usesAudio ? voiceAsset.id : '',
          keyframePrompt: shot.keyframe || '',
          motionPrompt: shot.motion || '',
        },
      }))
    }

    if (jobs.length === 0) {
      const message = missingKeyframes > 0
        ? `No videos queued. ${missingKeyframes} shot${missingKeyframes === 1 ? ' needs' : 's need'} keyframes first.`
        : missingVoices > 0
          ? `No videos queued. ${missingVoices} dialogue shot${missingVoices === 1 ? ' needs' : 's need'} voice audio first.`
          : skipped > 0
            ? 'Those shot videos are already queued or ready.'
            : 'No video jobs were queued.'
      setFormError(message)
      return { queued: 0, skipped, missingKeyframes, missingVoices, message }
    }

    const workflowIdsToValidate = Array.from(new Set(jobs.map((job) => job.workflowId)))
    const depsOk = await validateDependenciesForQueue(workflowIdsToValidate, 'short film videos')
    if (!depsOk) {
      return { queued: 0, skipped, missingKeyframes, missingVoices, message: 'Video queue blocked by missing workflow requirements.' }
    }

    const confirmed = await confirmLargeQueueBatch(jobs.length, 'short-film video')
    if (!confirmed) {
      const message = 'Video queue cancelled.'
      setFormError(message)
      return { queued: 0, skipped, missingKeyframes, missingVoices, message }
    }

    setGenerationQueue((prev) => [...prev, ...jobs])
    const detail = [
      skipped > 0 ? `${skipped} already ready/active` : '',
      missingKeyframes > 0 ? `${missingKeyframes} missing keyframes` : '',
      missingVoices > 0 ? `${missingVoices} missing voices` : '',
    ].filter(Boolean)
    setFormError(detail.length > 0 ? `Queued ${jobs.length} videos (${detail.join(', ')}).` : null)
    const message = `Queued ${jobs.length} LTX 2.3 video${jobs.length === 1 ? '' : 's'}${detail.length > 0 ? ` (${detail.join(', ')})` : ''}.`
    addComfyLog('status', `Short film videos queued: ${jobs.length} job${jobs.length === 1 ? '' : 's'}`)
    return { queued: jobs.length, skipped, missingKeyframes, missingVoices, message }
  }, [
    addComfyLog,
    assets,
    confirmLargeQueueBatch,
    createQueuedJob,
    generationQueue,
    isConnected,
    resolution.height,
    resolution.width,
    seed,
    validateDependenciesForQueue,
  ])

  const normalizeGeneratedYoloPlan = useCallback((rawPlan = [], options = {}) => (
    rawPlan.map((scene, sceneIndex) => {
      const sceneId = `S${sceneIndex + 1}`
      return {
        ...scene,
        id: sceneId,
        index: sceneIndex + 1,
        shots: (scene.shots || []).map((shot, shotIndex) => (
          normalizeShotForScene(sceneId, shot, shotIndex, shot, options)
        )),
      }
    })
  ), [])

  const buildYoloAdPlan = useCallback((options = {}) => {
    const scriptToUse = Object.prototype.hasOwnProperty.call(options, 'scriptOverride')
      ? String(options.scriptOverride || '')
      : yoloScript
    if (!scriptToUse.trim()) {
      setFormError('Paste an ad script first, then click Build Plan')
      return null
    }
    const effectiveAdStyleNotes = Object.prototype.hasOwnProperty.call(options, 'styleNotesOverride')
      ? sanitizeDirectorStyleNotesInput(options.styleNotesOverride)
      : sanitizeDirectorStyleNotesInput(yoloStyleNotes)
    if (effectiveAdStyleNotes !== yoloStyleNotes) {
      setYoloStyleNotes(effectiveAdStyleNotes)
    }
    const combinedAdStyleNotes = [effectiveAdStyleNotes, yoloAdReferenceStyleNotes].filter(Boolean).join(' ')
    const targetDuration = Object.prototype.hasOwnProperty.call(options, 'targetDurationOverride')
      ? Number(options.targetDurationOverride) || yoloTargetDuration
      : yoloTargetDuration
    const shotsPerScene = Object.prototype.hasOwnProperty.call(options, 'shotsPerSceneOverride')
      ? Number(options.shotsPerSceneOverride) || yoloShotsPerScene
      : yoloShotsPerScene
    const anglesPerShot = Object.prototype.hasOwnProperty.call(options, 'anglesPerShotOverride')
      ? Number(options.anglesPerShotOverride) || yoloAnglesPerShot
      : yoloAnglesPerShot
    const takesPerAngle = Object.prototype.hasOwnProperty.call(options, 'takesPerAngleOverride')
      ? Number(options.takesPerAngleOverride) || yoloTakesPerAngle
      : yoloTakesPerAngle
    const nextPlan = buildYoloPlanFromScript(scriptToUse, {
      targetDurationSeconds: targetDuration,
      shotsPerScene,
      anglesPerShot,
      takesPerAngle,
      styleNotes: combinedAdStyleNotes,
    })
    if (nextPlan.length === 0) {
      setFormError('Could not extract scenes from script')
      return null
    }
    const normalizedPlan = normalizeGeneratedYoloPlan(nextPlan)
    const nextPlanSignature = createYoloPlanSignature({
      mode: 'ad',
      script: scriptToUse,
      styleNotes: effectiveAdStyleNotes,
      referenceStyleNotes: yoloAdReferenceStyleNotes,
      targetDuration,
      shotsPerScene,
      anglesPerShot,
      takesPerAngle,
      productAssetId: Object.prototype.hasOwnProperty.call(options, 'productAssetIdOverride') ? (options.productAssetIdOverride || '') : (yoloAdProductAsset?.id || ''),
      modelAssetId: Object.prototype.hasOwnProperty.call(options, 'modelAssetIdOverride') ? (options.modelAssetIdOverride || '') : (yoloAdModelAsset?.id || ''),
      voiceoverAssetId: yoloAdVoiceoverAsset?.id || '',
      productName: Object.prototype.hasOwnProperty.call(options, 'productNameOverride') ? (options.productNameOverride || '') : yoloAdProductName,
      brandName: Object.prototype.hasOwnProperty.call(options, 'brandNameOverride') ? (options.brandNameOverride || '') : yoloAdBrandName,
      colorPalette: Object.prototype.hasOwnProperty.call(options, 'colorPaletteOverride') ? (options.colorPaletteOverride || '') : yoloAdColorPalette,
      logoConstraints: Object.prototype.hasOwnProperty.call(options, 'logoConstraintsOverride') ? (options.logoConstraintsOverride || '') : yoloAdLogoConstraints,
      spokespersonRole: Object.prototype.hasOwnProperty.call(options, 'spokespersonRoleOverride') ? (options.spokespersonRoleOverride || '') : yoloAdSpokespersonRole,
      wardrobeNotes: Object.prototype.hasOwnProperty.call(options, 'wardrobeNotesOverride') ? (options.wardrobeNotesOverride || '') : yoloAdWardrobeNotes,
      formatPreset: Object.prototype.hasOwnProperty.call(options, 'formatPresetOverride') ? (options.formatPresetOverride || '') : yoloAdFormatPreset,
      platformPreset: Object.prototype.hasOwnProperty.call(options, 'platformPresetOverride') ? (options.platformPresetOverride || '') : yoloAdPlatformPreset,
      consistency: yoloAdConsistency,
    })
    setYoloPlan(normalizedPlan)
    setYoloPlanSignature(nextPlanSignature)
    setFormError(null)
    return normalizedPlan
  }, [
    normalizeGeneratedYoloPlan,
    yoloAnglesPerShot,
    yoloScript,
    yoloShotsPerScene,
    yoloAdReferenceStyleNotes,
    yoloStyleNotes,
    yoloTakesPerAngle,
    yoloTargetDuration,
    yoloAdProductAsset?.id,
    yoloAdModelAsset?.id,
    yoloAdVoiceoverAsset?.id,
    yoloAdProductName,
    yoloAdBrandName,
    yoloAdColorPalette,
    yoloAdLogoConstraints,
    yoloAdSpokespersonRole,
    yoloAdWardrobeNotes,
    yoloAdFormatPreset,
    yoloAdPlatformPreset,
    yoloAdConsistency,
  ])

  /**
   * Build a music-mode plan for a specific target.
   *
   * `options.target` selects where the plan gets written:
   *   - undefined / null / 'active'  → active target (yoloMusicActiveScriptId)
   *   - 'master'                      → master regardless of active tab
   *   - <altSlotId>                   → a specific alt slot by id
   *
   * Alt-slot builds intentionally pass cast: [] to the planner because
   * b-roll passes have no performers and alt_performance passes inherit
   * the master's cast via the LLM prompt (the planner itself doesn't need
   * to resolve Artist: fields for alts — the LLM already baked them into
   * the Keyframe/Motion prompts). Keeping cast empty here avoids spurious
   * "unresolved artist" warnings on every b-roll pass.
   */
  const buildYoloMusicPlan = useCallback((options = {}) => {
    const rawTarget = Object.prototype.hasOwnProperty.call(options, 'target') ? options.target : 'active'
    let resolvedTargetId = null // null = master
    if (rawTarget === 'master') {
      resolvedTargetId = null
    } else if (rawTarget === 'active' || rawTarget == null) {
      resolvedTargetId = yoloMusicActiveScriptId || null
    } else {
      resolvedTargetId = String(rawTarget)
    }
    const targetSlot = resolvedTargetId
      ? yoloMusicAltScripts.find((entry) => entry.id === resolvedTargetId) || null
      : null
    if (resolvedTargetId && !targetSlot) {
      setFormError('Alt pass not found. Switch to it again and retry.')
      return null
    }
    const hasScriptOverride = Object.prototype.hasOwnProperty.call(options, 'scriptOverride')
    const scriptContent = hasScriptOverride
      ? String(options.scriptOverride || '')
      : (targetSlot ? targetSlot.script : yoloMusicScript)
    const isAltTarget = Boolean(targetSlot)
    const effectiveAudioAssetId = Object.prototype.hasOwnProperty.call(options, 'audioAssetIdOverride')
      ? String(options.audioAssetIdOverride || '')
      : yoloMusicAudioAssetId
    const effectiveLyrics = Object.prototype.hasOwnProperty.call(options, 'lyricsOverride')
      ? String(options.lyricsOverride || '')
      : yoloMusicLyrics
    const effectiveTargetDuration = Object.prototype.hasOwnProperty.call(options, 'targetDurationOverride')
      ? Number(options.targetDurationOverride)
      : yoloMusicTargetDuration
    const effectiveSongDuration = Object.prototype.hasOwnProperty.call(options, 'songDurationSecondsOverride')
      ? Number(options.songDurationSecondsOverride)
      : yoloMusicSongDurationSeconds
    const effectiveCast = Array.isArray(options.castOverride)
      ? options.castOverride
      : yoloMusicResolvedCast

    if (!effectiveAudioAssetId) {
      setFormError('Select the song audio asset first')
      return null
    }
    if (!String(scriptContent || '').trim()) {
      setFormError(isAltTarget
        ? 'This alt pass has no script yet — paste the LLM output into it first.'
        : 'Write a director script first (tip: click "Start from template")')
      return null
    }

    const effectiveStyleNotes = Object.prototype.hasOwnProperty.call(options, 'styleNotesOverride')
      ? String(options.styleNotesOverride || '').trim()
      : String(yoloMusicStyleNotes || '').trim()
    if (effectiveStyleNotes !== yoloMusicStyleNotes) {
      setYoloMusicStyleNotes(effectiveStyleNotes)
    }
    const effectiveConcept = Object.prototype.hasOwnProperty.call(options, 'conceptOverride')
      ? String(options.conceptOverride || '').trim()
      : String(yoloMusicConcept || '').trim()
    if (effectiveConcept !== yoloMusicConcept) {
      setYoloMusicConcept(effectiveConcept)
    }

    const { scenes: nextPlan, warnings: planWarnings } = buildMusicVideoPlanFromScript({
      script: scriptContent,
      lyrics: effectiveLyrics,
      concept: effectiveConcept,
      styleNotes: effectiveStyleNotes,
      targetDuration: effectiveTargetDuration,
      songDurationSeconds: effectiveSongDuration,
      cast: isAltTarget ? [] : effectiveCast,
      places: yoloMusicResolvedPlaces,
    })
    if (!Array.isArray(nextPlan) || nextPlan.length === 0) {
      setFormError('Could not parse the director script. Make sure each shot starts with "Shot N:" and includes at least a Keyframe prompt and a Motion prompt.')
      return null
    }

    // Stamp pass identity onto every scene so it survives into
    // flattenYoloPlanVariants → queue jobs → generated assets. Master gets a
    // synthetic `master` type so downstream code can treat every asset
    // uniformly; alt slots contribute their real passType + label so we can
    // distinguish Alt Performance vs Environmental vs Detail B-roll assets.
    const passMeta = isAltTarget
      ? {
        type: String(targetSlot.passType || 'alt_performance'),
        altSlotId: String(targetSlot.id || ''),
        altLabel: String(targetSlot.label || ''),
      }
      : { type: 'master', altSlotId: null, altLabel: 'Master Performance' }
    const normalizedPlan = normalizeGeneratedYoloPlan(nextPlan, {
      minDurationSeconds: MUSIC_VIDEO_SHOT_DEFAULTS.minShotLengthSeconds,
      maxDurationSeconds: MUSIC_VIDEO_SHOT_DEFAULTS.maxShotLengthSeconds,
    }).map((scene) => ({
      ...scene,
      pass: passMeta,
    }))
    const signature = makeMusicPlanSignature({
      script: scriptContent,
      concept: effectiveConcept,
      styleNotes: effectiveStyleNotes,
      audioAssetId: effectiveAudioAssetId,
      cast: effectiveCast,
      lyrics: effectiveLyrics,
      targetDuration: effectiveTargetDuration,
    })
    const rawWarnings = Array.isArray(planWarnings) ? planWarnings : []
    // Alt builds pass cast:[] to the planner on purpose (alt passes either
    // have no performers, as for b-roll, or inherit cast via the LLM prompt
    // for alt_performance). Cast-resolution warnings are therefore expected
    // on every Artist-bearing shot and would flood the warnings panel with
    // noise. Strip those kinds for alt targets only.
    const IRRELEVANT_KINDS_FOR_ALT = new Set(['unresolved-artist-override', 'too-many-artists'])
    const safeWarnings = isAltTarget
      ? rawWarnings.filter((w) => !IRRELEVANT_KINDS_FOR_ALT.has(w?.kind))
      : rawWarnings
    if (isAltTarget) {
      setYoloMusicAltScripts((prev) => prev.map((entry) => entry.id === resolvedTargetId
        ? { ...entry, plan: normalizedPlan, planSignature: signature, planWarnings: safeWarnings }
        : entry))
    } else {
      setYoloMusicPlan(normalizedPlan)
      setYoloMusicPlanSignature(signature)
      // Surface planner warnings (unresolved Artist: names, unknown lyric tags,
      // too-many-artists overflow) in the music-mode warning state. These are
      // advisory and do NOT block the build — the plan already fell back to a
      // sensible default.
      setYoloMusicPlanWarnings(safeWarnings)
    }
    setFormError(null)
    return normalizedPlan
  }, [
    makeMusicPlanSignature,
    normalizeGeneratedYoloPlan,
    yoloMusicActiveScriptId,
    yoloMusicAltScripts,
    yoloMusicAudioAssetId,
    yoloMusicResolvedCast,
    yoloMusicResolvedPlaces,
    yoloMusicConcept,
    yoloMusicLyrics,
    yoloMusicScript,
    yoloMusicSongDurationSeconds,
    yoloMusicStyleNotes,
    yoloMusicTargetDuration,
  ])

  const buildActiveYoloPlan = useCallback((options = {}) => (
    isYoloMusicMode ? buildYoloMusicPlan(options) : buildYoloAdPlan(options)
  ), [buildYoloAdPlan, buildYoloMusicPlan, isYoloMusicMode])
  const handleBuildActiveYoloPlan = useCallback((options = {}) => {
    if (isYoloMusicMode) {
      // Reset the active target's plan first so the Build → reflow
      // produces clean state. Master uses the dedicated yoloMusicPlan
      // setters; alt targets write into the alt slot.
      if (yoloMusicActiveScriptId) {
        const targetId = yoloMusicActiveScriptId
        setYoloMusicAltScripts((prev) => prev.map((entry) => entry.id === targetId
          ? { ...entry, plan: [], planSignature: '', planWarnings: [] }
          : entry))
      } else {
        setYoloMusicPlan([])
        setYoloMusicPlanSignature('')
        setYoloMusicPlanWarnings([])
      }
    } else {
      setYoloPlan([])
      setYoloPlanSignature('')
    }
    const nextPlan = buildActiveYoloPlan({ styleNotesOverride: '', ...(options || {}) })
    if (Array.isArray(nextPlan) && nextPlan.length > 0) {
      setDirectorSubTab('scene-shot')
    }
    return nextPlan
  }, [buildActiveYoloPlan, isYoloMusicMode, yoloMusicActiveScriptId])

  const updateYoloShot = useCallback((sceneId, shotId, updater) => {
    setYoloActivePlan((prevPlan) => prevPlan.map((scene) => {
      if (scene.id !== sceneId) return scene
      const nextShots = (scene.shots || []).map((shot, shotIndex) => {
        if (shot.id !== shotId) return normalizeShotForScene(scene.id, shot, shotIndex, shot)
        const updatedShot = typeof updater === 'function'
          ? updater(shot, shotIndex, scene)
          : { ...shot, ...updater }
        return normalizeShotForScene(scene.id, updatedShot, shotIndex, shot)
      })
      return { ...scene, shots: nextShots }
    }))
  }, [setYoloActivePlan])

  const handleYoloShotImageBeatChange = useCallback((sceneId, shotId, value) => {
    updateYoloShot(sceneId, shotId, (shot) => ({ ...shot, imageBeat: value }))
  }, [updateYoloShot])

  const handleYoloShotNanoBananaReferencesChange = useCallback((sceneId, shotId, patch = {}) => {
    updateYoloShot(sceneId, shotId, (shot) => {
      const nextShot = { ...shot }
      if (Object.prototype.hasOwnProperty.call(patch, 'enabled')) {
        nextShot.nanoBananaReferenceOverrideEnabled = Boolean(patch.enabled)
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'referenceAssetId1')) {
        nextShot.nanoBananaReferenceAssetId1 = patch.referenceAssetId1 || ''
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'referenceAssetId2')) {
        nextShot.nanoBananaReferenceAssetId2 = patch.referenceAssetId2 || ''
      }
      if (patch.clear) {
        nextShot.nanoBananaReferenceOverrideEnabled = false
        nextShot.nanoBananaReferenceAssetId1 = ''
        nextShot.nanoBananaReferenceAssetId2 = ''
      }
      return nextShot
    })
  }, [updateYoloShot])

  const handleReplaceYoloMusicKeyframe = useCallback(async ({ sceneId, shotId, assetId = '', file = null } = {}) => {
    if (!isYoloMusicMode) return null
    const variant = (yoloQueueVariants || []).find((entry) => (
      String(entry?.sceneId || '') === String(sceneId || '') &&
      String(entry?.shotId || '') === String(shotId || '')
    ))
    if (!variant?.key) {
      const message = 'Parse the music video script before replacing a keyframe.'
      setFormError(message)
      throw new Error(message)
    }
    if (!currentProjectHandle) {
      const message = 'Open a project folder before replacing a keyframe.'
      setFormError(message)
      throw new Error(message)
    }

    const sourceAsset = assetId ? assets.find((asset) => asset?.id === assetId) || null : null
    if (!file && !sourceAsset) {
      const message = 'Choose an image asset or import an image file first.'
      setFormError(message)
      throw new Error(message)
    }
    if (sourceAsset && sourceAsset.type !== 'image') {
      const message = 'Only image assets can replace keyframes.'
      setFormError(message)
      throw new Error(message)
    }
    if (file && file.type && !String(file.type).startsWith('image/')) {
      const message = 'Only image files can replace keyframes.'
      setFormError(message)
      throw new Error(message)
    }

    try {
      let assetInfo = {}
      let assetUrl = ''
      let sourceName = ''
      let sourceIsStoredFile = false

      if (file) {
        assetInfo = await importAsset(currentProjectHandle, file, 'images')
        assetUrl = URL.createObjectURL(file)
        sourceName = file.name || assetInfo.name || 'Imported image'
        sourceIsStoredFile = true
      } else if (sourceAsset) {
        sourceName = sourceAsset.name || sourceAsset.path || sourceAsset.id || 'Project image'
        sourceIsStoredFile = Boolean(sourceAsset.isImported || sourceAsset.path || sourceAsset.absolutePath)
        assetInfo = {
          path: sourceAsset.path || undefined,
          absolutePath: sourceAsset.absolutePath || undefined,
          size: sourceAsset.size,
          mimeType: sourceAsset.mimeType,
          width: sourceAsset.width ?? sourceAsset.settings?.width,
          height: sourceAsset.height ?? sourceAsset.settings?.height,
        }
        assetUrl = sourceAsset.url || sourceAsset.thumbnailUrl || sourceAsset.proxyUrl || ''
        if (!assetUrl && sourceAsset.path) {
          assetUrl = await getProjectFileUrl(currentProjectHandle, sourceAsset.path)
        }
      }

      if (!assetUrl && !assetInfo.path && !assetInfo.absolutePath) {
        throw new Error('Could not resolve the replacement image file.')
      }

      const directorMeta = {
        mode: 'music',
        stage: 'storyboard',
        workflowId: 'manual-keyframe-replacement',
        key: variant.key,
        sceneId: variant.sceneId,
        shotId: variant.shotId,
        angle: variant.angle,
        take: variant.take,
        durationSeconds: variant.durationSeconds,
        profile: yoloMusicQualityProfile,
        pass: (variant?.pass && typeof variant.pass === 'object') ? variant.pass : null,
        coverage: (variant?.coverage && typeof variant.coverage === 'object') ? variant.coverage : null,
        manualReplacement: {
          source: file ? 'upload' : 'asset',
          sourceAssetId: sourceAsset?.id || null,
          sourceName,
        },
      }
      const folderName = buildDirectorGeneratedFolderName(directorMeta, directorMeta.workflowId, 'image') || 'MVC Keyframes'
      const folderId = ensureAssetFolderPath(['Generated', folderName])
      const baseName = buildDirectorAssetDisplayName(directorMeta, directorMeta.workflowId) || 'MVC_keyframe'
      const replacementName = `${baseName}_manual`
      const prompt = String(variant.storyboardPrompt || variant.prompt || '').trim()
      const addedAsset = addAsset({
        ...assetInfo,
        name: replacementName,
        type: 'image',
        url: assetUrl || assetInfo.url || '',
        prompt,
        isImported: sourceIsStoredFile,
        yolo: directorMeta,
        folderId,
        settings: {
          ...(sourceAsset?.settings || {}),
          ...(assetInfo.settings || {}),
          width: assetInfo.width ?? sourceAsset?.width ?? sourceAsset?.settings?.width,
          height: assetInfo.height ?? sourceAsset?.height ?? sourceAsset?.settings?.height,
          manualKeyframeReplacement: true,
          sourceAssetId: sourceAsset?.id || undefined,
          sourceAssetName: sourceName || undefined,
        },
      })
      await saveProject?.()
      setFormError(null)
      addComfyLog('ok', `Replaced keyframe for ${variant.shotId || variant.key} with ${sourceName || 'image'}.`)
      return addedAsset
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || 'Failed to replace keyframe')
      setFormError(message)
      addComfyLog('error', `Keyframe replacement failed: ${message}`)
      throw error
    }
  }, [
    addAsset,
    addComfyLog,
    assets,
    currentProjectHandle,
    isYoloMusicMode,
    saveProject,
    yoloMusicQualityProfile,
    yoloQueueVariants,
  ])

  const handleReplaceYoloMusicVideo = useCallback(async ({ sceneId, shotId, assetId = '', file = null, workflowId = '' } = {}) => {
    if (!isYoloMusicMode) return null
    const variant = (yoloQueueVariants || []).find((entry) => (
      String(entry?.sceneId || '') === String(sceneId || '') &&
      String(entry?.shotId || '') === String(shotId || '')
    ))
    if (!variant?.key) {
      const message = 'Parse the music video script before replacing a video.'
      setFormError(message)
      throw new Error(message)
    }
    if (!currentProjectHandle) {
      const message = 'Open a project folder before replacing a video.'
      setFormError(message)
      throw new Error(message)
    }

    const sourceAsset = assetId ? assets.find((asset) => asset?.id === assetId) || null : null
    if (!file && !sourceAsset) {
      const message = 'Choose a video asset or import a video file first.'
      setFormError(message)
      throw new Error(message)
    }
    if (sourceAsset && sourceAsset.type !== 'video') {
      const message = 'Only video assets can replace Step 5 videos.'
      setFormError(message)
      throw new Error(message)
    }
    if (file && file.type && !String(file.type).startsWith('video/')) {
      const message = 'Only video files can replace Step 5 videos.'
      setFormError(message)
      throw new Error(message)
    }

    try {
      let assetInfo = {}
      let assetUrl = ''
      let sourceName = ''
      let sourceIsStoredFile = false

      if (file) {
        assetInfo = await importAsset(currentProjectHandle, file, 'video')
        assetUrl = URL.createObjectURL(file)
        sourceName = file.name || assetInfo.name || 'Imported video'
        sourceIsStoredFile = true
      } else if (sourceAsset) {
        sourceName = sourceAsset.name || sourceAsset.path || sourceAsset.id || 'Project video'
        sourceIsStoredFile = Boolean(sourceAsset.isImported || sourceAsset.path || sourceAsset.absolutePath)
        assetInfo = {
          path: sourceAsset.path || undefined,
          absolutePath: sourceAsset.absolutePath || undefined,
          size: sourceAsset.size,
          mimeType: sourceAsset.mimeType,
          duration: sourceAsset.duration ?? sourceAsset.settings?.duration,
          width: sourceAsset.width ?? sourceAsset.settings?.width,
          height: sourceAsset.height ?? sourceAsset.settings?.height,
          fps: sourceAsset.fps ?? sourceAsset.settings?.fps,
          hasAudio: sourceAsset.hasAudio,
          audioEnabled: sourceAsset.audioEnabled,
          videoCodec: sourceAsset.videoCodec,
          audioCodec: sourceAsset.audioCodec,
        }
        assetUrl = sourceAsset.url || sourceAsset.thumbnailUrl || sourceAsset.proxyUrl || ''
        if (!assetUrl && sourceAsset.path) {
          assetUrl = await getProjectFileUrl(currentProjectHandle, sourceAsset.path)
        }
      }

      if (!assetUrl && !assetInfo.path && !assetInfo.absolutePath) {
        throw new Error('Could not resolve the replacement video file.')
      }

      const effectiveWorkflowId = String(workflowId || yoloDefaultVideoWorkflowId || MUSIC_VIDEO_SHOT_WORKFLOW_ID).trim()
      const directorMeta = {
        mode: 'music',
        stage: 'video',
        workflowId: effectiveWorkflowId,
        key: getMusicVideoVariantWorkflowKey(variant.key, effectiveWorkflowId),
        variantKey: variant.key,
        sceneId: variant.sceneId,
        shotId: variant.shotId,
        angle: variant.angle,
        take: variant.take,
        durationSeconds: variant.durationSeconds,
        profile: yoloMusicQualityProfile,
        pass: (variant?.pass && typeof variant.pass === 'object') ? variant.pass : null,
        coverage: (variant?.coverage && typeof variant.coverage === 'object') ? variant.coverage : null,
        manualReplacement: {
          source: file ? 'upload' : 'asset',
          sourceAssetId: sourceAsset?.id || null,
          sourceName,
        },
      }
      const folderName = buildDirectorGeneratedFolderName(directorMeta, directorMeta.workflowId, 'video') || 'MVC Videos'
      const folderId = ensureAssetFolderPath(['Generated', folderName])
      const baseName = buildDirectorAssetDisplayName(directorMeta, directorMeta.workflowId) || 'MVC_video'
      const replacementName = `${baseName}_manual`
      const prompt = String(variant.videoPrompt || variant.prompt || '').trim()
      const addedAsset = addAsset({
        ...assetInfo,
        name: replacementName,
        type: 'video',
        url: assetUrl || assetInfo.url || '',
        prompt,
        isImported: sourceIsStoredFile,
        yolo: directorMeta,
        folderId,
        settings: {
          ...(sourceAsset?.settings || {}),
          ...(assetInfo.settings || {}),
          duration: assetInfo.duration ?? sourceAsset?.duration ?? sourceAsset?.settings?.duration,
          fps: assetInfo.fps ?? sourceAsset?.fps ?? sourceAsset?.settings?.fps ?? yoloVideoFps,
          width: assetInfo.width ?? sourceAsset?.width ?? sourceAsset?.settings?.width,
          height: assetInfo.height ?? sourceAsset?.height ?? sourceAsset?.settings?.height,
          manualVideoReplacement: true,
          sourceAssetId: sourceAsset?.id || undefined,
          sourceAssetName: sourceName || undefined,
        },
        hasAudio: assetInfo.hasAudio ?? sourceAsset?.hasAudio,
        audioEnabled: assetInfo.audioEnabled ?? sourceAsset?.audioEnabled,
        videoCodec: assetInfo.videoCodec ?? sourceAsset?.videoCodec,
        audioCodec: assetInfo.audioCodec ?? sourceAsset?.audioCodec,
      })
      await saveProject?.()
      setFormError(null)
      addComfyLog('ok', `Replaced video for ${variant.shotId || variant.key} with ${sourceName || 'video'}.`)
      return addedAsset
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || 'Failed to replace video')
      setFormError(message)
      addComfyLog('error', `Video replacement failed: ${message}`)
      throw error
    }
  }, [
    addAsset,
    addComfyLog,
    assets,
    currentProjectHandle,
    isYoloMusicMode,
    saveProject,
    yoloDefaultVideoWorkflowId,
    yoloMusicQualityProfile,
    yoloQueueVariants,
    yoloVideoFps,
  ])

  const handleYoloShotVideoBeatChange = useCallback((sceneId, shotId, value) => {
    updateYoloShot(sceneId, shotId, (shot) => ({
      ...shot,
      videoBeat: value,
      beat: value,
      shotPrompt: value,
    }))
  }, [updateYoloShot])

  const handleYoloShotCameraDirectionChange = useCallback((sceneId, shotId, value) => {
    updateYoloShot(sceneId, shotId, (shot) => ({ ...shot, cameraDirection: value }))
  }, [updateYoloShot])

  const handleYoloShotCameraPresetChange = useCallback((sceneId, shotId, presetId) => {
    updateYoloShot(sceneId, shotId, (shot) => {
      const targetCount = Math.max(1, Number(shot?.angles?.length) || Number(yoloActiveAnglesPerShot) || 1)
      if (presetId === 'auto') {
        return {
          ...shot,
          cameraPresetId: 'auto',
          angles: String(shot?.shotType || '').trim()
            ? [String(shot.shotType).trim()]
            : shot.angles,
        }
      }
      return {
        ...shot,
        cameraPresetId: String(presetId || 'auto'),
        angles: resolveCameraPresetAngles(presetId, targetCount),
      }
    })
  }, [updateYoloShot, yoloActiveAnglesPerShot])

  const handleYoloShotDurationChange = useCallback((sceneId, shotId, value) => {
    updateYoloShot(sceneId, shotId, (shot) => ({
      ...shot,
      durationSeconds: clampNumberValue(value, 2, 5, shot.durationSeconds),
    }))
  }, [updateYoloShot])

  const handleYoloShotTakesChange = useCallback((sceneId, shotId, value) => {
    updateYoloShot(sceneId, shotId, (shot) => ({
      ...shot,
      takesPerAngle: Math.round(clampNumberValue(value, 1, 4, shot.takesPerAngle)),
    }))
  }, [updateYoloShot])

  // --- Music-video cast roster handlers -----------------------------------
  // The roster is a flat array; each row is edited by id. When the user picks
  // an image asset we also auto-derive a slug from its name (but leave the
  // slug editable — users sometimes want "rose" even when the asset is named
  // "rose_portrait_v2.png").
  const handleYoloMusicCastAdd = useCallback(() => {
    setYoloMusicCast((prev) => {
      const next = [...(prev || [])]
      next.push({
        id: `cast-${Date.now()}-${next.length}`,
        slug: '',
        label: '',
        assetId: null,
        role: next.length === 0 ? 'lead' : 'co_lead',
        notes: '',
      })
      return next
    })
  }, [])
  const handleYoloMusicCastRemove = useCallback((castId) => {
    setYoloMusicCast((prev) => (prev || []).filter((entry) => entry?.id !== castId))
  }, [])
  const handleYoloMusicCastAssetChange = useCallback((castId, nextAssetId) => {
    setYoloMusicCast((prev) => (prev || []).map((entry) => {
      if (entry?.id !== castId) return entry
      const assetId = nextAssetId || null
      // If the row has no slug/label yet, seed them from the picked asset's
      // name so the user immediately sees a usable "rose" / "jake" handle.
      let { slug, label } = entry
      if (assetId && (!slug || !label)) {
        const asset = assets.find((a) => a?.id === assetId)
        const rawName = asset?.name || ''
        const stripped = rawName.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim()
        if (!slug) slug = normalizeCastSlug(stripped) || normalizeCastSlug(rawName)
        if (!label) label = stripped || rawName
      }
      return { ...entry, assetId, slug, label }
    }))
  }, [assets])
  const handleYoloMusicCastSlugChange = useCallback((castId, rawValue) => {
    const slug = normalizeCastSlug(rawValue)
    setYoloMusicCast((prev) => (prev || []).map((entry) => (
      entry?.id === castId ? { ...entry, slug } : entry
    )))
  }, [])
  const handleYoloMusicCastLabelChange = useCallback((castId, label) => {
    setYoloMusicCast((prev) => (prev || []).map((entry) => (
      entry?.id === castId ? { ...entry, label: String(label || '').slice(0, 60) } : entry
    )))
  }, [])
  const handleYoloMusicCastRoleChange = useCallback((castId, role) => {
    setYoloMusicCast((prev) => (prev || []).map((entry) => (
      entry?.id === castId ? { ...entry, role } : entry
    )))
  }, [])
  const handleYoloMusicCastNotesChange = useCallback((castId, notes) => {
    setYoloMusicCast((prev) => (prev || []).map((entry) => (
      entry?.id === castId ? { ...entry, notes: String(notes || '').slice(0, 160) } : entry
    )))
  }, [])

  /**
   * Build the LLM prompt for a given pass configuration using the current
   * song/cast/concept context plus the current master script. Shared by
   * "create a new alt slot" and "re-copy this existing alt slot's prompt".
   */
  const buildMusicVideoAltPrompt = useCallback(({ passType, variantDescriptor }) => (
    buildMusicVideoLLMPrompt({
      songName: yoloMusicAudioAsset?.name || '',
      songDurationSeconds: yoloMusicSongDurationSeconds,
      targetDuration: yoloMusicTargetDuration,
      concept: yoloMusicConcept,
      styleNotes: yoloMusicBriefStyleNotes,
      lyrics: yoloMusicLyrics,
      cast: yoloMusicResolvedCast,
      places: yoloMusicResolvedPlaces,
      pass: passType,
      variantDescriptor,
      masterScript: yoloMusicScript,
    })
  ), [
    yoloMusicAudioAsset?.name,
    yoloMusicSongDurationSeconds,
    yoloMusicTargetDuration,
    yoloMusicConcept,
    yoloMusicBriefStyleNotes,
    yoloMusicLyrics,
    yoloMusicResolvedCast,
    yoloMusicResolvedPlaces,
    yoloMusicScript,
  ])

  const handleCopyMusicVideoLlmPrompt = useCallback(async (options = {}) => {
    const llmPrompt = buildMusicVideoLLMPrompt({
      songName: yoloMusicAudioAsset?.name || '',
      songDurationSeconds: yoloMusicSongDurationSeconds,
      targetDuration: yoloMusicTargetDuration,
      concept: yoloMusicConcept,
      styleNotes: yoloMusicBriefStyleNotes,
      lyrics: yoloMusicLyrics,
      cast: yoloMusicResolvedCast,
      places: yoloMusicResolvedPlaces,
      coveragePlan: options.coveragePlan || null,
    })
    // `copy: false` hands the brief back without touching the clipboard, for
    // writing the script inside Velorn.
    if (options.copy === false) return llmPrompt
    await copyTextToClipboard(llmPrompt)
    setFormError(null)
    addComfyLog('status', 'Music video LLM brief copied.')
    return llmPrompt
  }, [
    addComfyLog,
    yoloMusicAudioAsset?.name,
    yoloMusicSongDurationSeconds,
    yoloMusicTargetDuration,
    yoloMusicConcept,
    yoloMusicBriefStyleNotes,
    yoloMusicLyrics,
    yoloMusicResolvedCast,
    yoloMusicResolvedPlaces,
  ])

  /**
   * Create a new alt-script slot for the given pass type, set it active,
   * and copy the corresponding LLM prompt to the clipboard so the user
   * can immediately paste it into their model of choice.
   *
   * Gated on the master script existing — alt passes inherit the master's
   * timings/lyrics, so without a master there's nothing to anchor to.
   */
  const handleCreateMusicAltScript = useCallback(({ passType, variantDescriptor = '' }) => {
    if (!yoloMusicScript.trim()) {
      setFormError('Write or paste your master Director Script first — alt passes inherit its timings.')
      return null
    }
    const variant = String(variantDescriptor || '').trim()
    const newSlot = {
      id: makeAltScriptId(),
      passType,
      label: deriveAltScriptLabel(passType, variant, yoloMusicAltScripts),
      variantDescriptor: variant,
      script: '',
      createdAt: Date.now(),
    }
    setYoloMusicAltScripts((prev) => [...prev, newSlot])
    setYoloMusicActiveScriptId(newSlot.id)
    setFormError(null)
    const prompt = buildMusicVideoAltPrompt({ passType, variantDescriptor: variant })
    void copyTextToClipboard(prompt)
    return newSlot
  }, [
    yoloMusicScript,
    yoloMusicAltScripts,
    buildMusicVideoAltPrompt,
  ])

  const handleMusicAltScriptRename = useCallback((slotId, label) => {
    setYoloMusicAltScripts((prev) => prev.map((entry) => (
      entry.id === slotId ? { ...entry, label: String(label || '').slice(0, 80) } : entry
    )))
  }, [])

  const handleMusicAltScriptChangeContent = useCallback((slotId, script) => {
    setYoloMusicAltScripts((prev) => prev.map((entry) => (
      entry.id === slotId ? { ...entry, script: String(script || '') } : entry
    )))
  }, [])

  const handleMusicScriptQuickChip = useCallback((scriptLine) => {
    const snippet = String(scriptLine || '').trim()
    if (!snippet) return

    const appendSnippet = (currentScript) => {
      const current = String(currentScript || '').trimEnd()
      const separator = current ? '\n' : ''
      return `${current}${separator}${snippet}\n`
    }

    if (yoloMusicIsMasterActive) {
      setYoloMusicScript((current) => appendSnippet(current))
      return
    }

    if (yoloMusicActiveAltScript?.id) {
      handleMusicAltScriptChangeContent(
        yoloMusicActiveAltScript.id,
        appendSnippet(yoloMusicActiveAltScript.script)
      )
    }
  }, [handleMusicAltScriptChangeContent, yoloMusicActiveAltScript, yoloMusicIsMasterActive])

  const handleAdScriptQuickChip = useCallback((scriptLine) => {
    const snippet = String(scriptLine || '').trim()
    if (!snippet) return
    setYoloScript((currentScript) => {
      const current = String(currentScript || '').trimEnd()
      const separator = current ? '\n' : ''
      return `${current}${separator}${snippet}\n`
    })
  }, [])

  const handleAdStyleSnippetApply = useCallback((notes) => {
    const snippet = String(notes || '').trim()
    if (!snippet) return
    setYoloStyleNotes((current) => {
      const existing = sanitizeDirectorStyleNotesInput(current)
      if (!existing) return snippet
      if (existing.includes(snippet)) return existing
      return `${existing}\n${snippet}`
    })
  }, [])

  const handleAdFormatPresetChange = useCallback((presetId) => {
    const preset = YOLO_AD_FORMAT_PRESETS.find((option) => option.id === presetId) || YOLO_AD_FORMAT_PRESETS[0]
    setYoloAdFormatPreset(preset?.id || presetId)
    if (preset?.styleNotes) {
      handleAdStyleSnippetApply(preset.styleNotes)
    }
  }, [handleAdStyleSnippetApply])

  const handleAdPlatformPresetChange = useCallback((presetId) => {
    const preset = YOLO_AD_PLATFORM_PRESETS.find((option) => option.id === presetId) || YOLO_AD_PLATFORM_PRESETS[0]
    if (!preset) return
    setYoloAdPlatformPreset(preset.id)
    setResolution({ width: preset.width, height: preset.height })
    setImageResolution({ width: preset.width, height: preset.height })
    const preferredDuration = Array.isArray(preset.durationPresets) ? preset.durationPresets[0] : null
    if (preferredDuration) setYoloTargetDuration(preferredDuration)
  }, [])

  const handleInsertAdNativeTextClips = useCallback(() => {
    if (yoloAdNativeTextEntries.length === 0) {
      setFormError('No Text overlay or End card fields found in the current ad plan. Build the plan after adding those fields.')
      return
    }
    const videoTrack = timelineAddTrack
      ? timelineAddTrack('video', { name: 'Ad Text Cards' })
      : (timelineTracks || []).find((track) => track?.type === 'video')
    if (!videoTrack) {
      setFormError('Add a video track on the timeline first, then insert ad text overlays.')
      return
    }

    yoloAdNativeTextEntries.forEach((entry, index) => {
      const isEndCard = entry.kind === 'end-card'
      timelineAddTextClip(videoTrack.id, {
        text: entry.text,
        duration: entry.duration,
        fontSize: isEndCard ? 72 : 46,
        fontWeight: 'bold',
        textColor: '#FFFFFF',
        backgroundColor: isEndCard ? 'rgba(0,0,0,0.78)' : 'rgba(0,0,0,0.35)',
        backgroundOpacity: isEndCard ? 70 : 35,
        backgroundPadding: isEndCard ? 42 : 22,
        textAlign: 'center',
        verticalAlign: isEndCard ? 'center' : 'bottom',
        strokeColor: '#000000',
        strokeWidth: isEndCard ? 0 : 2,
        shadow: true,
        shadowBlur: 12,
        saveHistory: index === 0,
      }, entry.startTime)
    })
    setFormError(null)
    addComfyLog('status', `Inserted ${yoloAdNativeTextEntries.length} editor-native ad text clip${yoloAdNativeTextEntries.length === 1 ? '' : 's'}`)
  }, [addComfyLog, timelineAddTextClip, timelineAddTrack, timelineTracks, yoloAdNativeTextEntries])

  const handleAssembleAdTimeline = useCallback(async (options = {}) => {
    if (isYoloMusicMode) {
      return { ok: false, message: 'Switch to Ad Creation first.' }
    }
    if (yoloActivePlanIsStale) {
      return { ok: false, message: 'Rebuild the current ad plan before assembling the timeline.' }
    }
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      return { ok: false, message: 'Build the ad plan before assembling the timeline.' }
    }
    if (!timelineAddClip || !timelineAddTrack) {
      return { ok: false, message: 'Timeline tools are not ready yet.' }
    }

    const workflowId = String(options?.workflowId || yoloAdLocalVideoWorkflowId || yoloDefaultVideoWorkflowId || '').trim()
    const workflowLabel = String(options?.workflowLabel || getWorkflowDisplayLabel(workflowId) || 'Video pass').trim()
    const includeLinkedVideoAudio = Boolean(options?.includeLinkedVideoAudio)
    const linkedVideoAudioTrackName = String(options?.linkedVideoAudioTrackName || 'Ad - Clip Audio').trim() || 'Ad - Clip Audio'
    const timelineResolution = {
      width: Number(options?.resolution?.width || resolution.width) || null,
      height: Number(options?.resolution?.height || resolution.height) || null,
    }
    const timelineResolutionLabel = timelineResolution.width && timelineResolution.height
      ? `${timelineResolution.width}x${timelineResolution.height}`
      : ''
    const adTimelineDetail = [
      [yoloAdBrandName, yoloAdProductName].map((value) => String(value || '').trim()).filter(Boolean).join(' '),
      timelineResolutionLabel,
    ].filter(Boolean).join(' - ') || 'Ad Creation'
    const timelineResult = await ensureGeneratedEditTimeline({
      name: buildGeneratedEditTimelineName('Ad Edit', adTimelineDetail),
      width: timelineResolution.width,
      height: timelineResolution.height,
      fps: Number(yoloVideoFps) || null,
      color: '#22c55e',
    })
    if (!timelineResult.ok) {
      setFormError(timelineResult.message)
      return timelineResult
    }

    const trackName = `Ad - ${workflowLabel || 'Video pass'}`
    const variantByShotKey = new Map()
    for (const variant of yoloQueueVariants || []) {
      const key = `${variant?.sceneId || ''}|${variant?.shotId || ''}`
      if (key !== '|' && !variantByShotKey.has(key)) variantByShotKey.set(key, variant)
    }

    const latestVideoAssetByKey = new Map()
    // Cross-model fallback: most recent ready video per shot variant, regardless of
    // which video model produced it. Lets a mixed Seedance / LTX / WAN ad assemble
    // fully instead of only the currently-selected model's clips.
    const latestVideoAssetByVariantKey = new Map()
    for (const asset of assets || []) {
      if (asset?.type !== 'video') continue
      if (asset?.yolo?.mode === 'music' || asset?.yolo?.stage !== 'video') continue
      const assetWorkflowId = String(asset?.yolo?.workflowId || '').trim()
      const variantKey = String(asset?.yolo?.variantKey || '').trim()
      const keys = [
        asset?.yolo?.key,
        variantKey && assetWorkflowId ? getAdVideoVariantWorkflowKey(variantKey, assetWorkflowId) : '',
        variantKey && !assetWorkflowId ? variantKey : '',
      ].filter(Boolean)
      if (keys.length === 0) continue
      const assetTime = new Date(asset.createdAt || 0).getTime()
      for (const key of keys) {
        const existing = latestVideoAssetByKey.get(key)
        const existingTime = existing ? new Date(existing.createdAt || 0).getTime() : -1
        if (!existing || assetTime >= existingTime) latestVideoAssetByKey.set(key, asset)
      }
      if (variantKey) {
        const existingVar = latestVideoAssetByVariantKey.get(variantKey)
        const existingVarTime = existingVar ? new Date(existingVar.createdAt || 0).getTime() : -1
        if (!existingVar || assetTime >= existingVarTime) latestVideoAssetByVariantKey.set(variantKey, asset)
      }
    }

    const fps = Number(useTimelineStore.getState().timelineFps) || Number(timelineFps) || Number(yoloVideoFps) || 24
    const minClipDuration = 1 / Math.max(1, fps)
    const rows = []
    const missingRows = []
    let cursor = 0
    for (const scene of yoloActivePlan || []) {
      for (const shot of scene?.shots || []) {
        const variant = variantByShotKey.get(`${scene?.id || ''}|${shot?.id || ''}`) || null
        const requestedDuration = Math.max(0.5, Number(shot?.durationSeconds ?? variant?.durationSeconds ?? 0) || 3)
        const workflowScopedKey = variant?.key ? getAdVideoVariantWorkflowKey(variant.key, workflowId) : ''
        const videoAsset = workflowScopedKey
          ? latestVideoAssetByKey.get(workflowScopedKey) || null
          : null
        const fallbackAsset = variant?.key ? latestVideoAssetByKey.get(variant.key) || null : null
        // Prefer the selected model's clip; otherwise place the most recent clip from
        // any model so mixed-model ads (e.g. Seedance talking shots + LTX/WAN b-roll)
        // assemble completely instead of leaving gaps.
        const crossModelAsset = variant?.key ? latestVideoAssetByVariantKey.get(variant.key) || null : null
        const selectedAsset = videoAsset || fallbackAsset || crossModelAsset
        if (!variant || !selectedAsset) {
          missingRows.push({ scene, shot, variant })
          cursor += requestedDuration
          continue
        }

        const sourceDuration = Number(selectedAsset?.settings?.duration ?? selectedAsset?.duration ?? requestedDuration)
        const safeDuration = Math.max(
          minClipDuration,
          Number.isFinite(sourceDuration) && sourceDuration > 0
            ? Math.min(requestedDuration || sourceDuration, sourceDuration)
            : requestedDuration
        )
        rows.push({
          scene,
          shot,
          variant,
          asset: selectedAsset,
          startTime: cursor,
          duration: safeDuration,
        })
        cursor += requestedDuration
      }
    }

    if (rows.length === 0) {
      const message = missingRows.length > 0
        ? `No ready ${workflowLabel} ad videos found yet. Generate videos first, then assemble the timeline.`
        : 'No ad shots found to assemble.'
      setFormError(message)
      return { ok: false, message }
    }

    const timelineState = useTimelineStore.getState()
    const previousAssemblyClipIds = (timelineState.clips || [])
      .filter((clip) => {
        const meta = clip?.metadata?.adTimelineAssembly
        if (meta?.mode !== AD_TIMELINE_ASSEMBLY_MODE) return false
        if (meta.kind === 'voiceover-audio') return true
        return String(meta.workflowId || '') === workflowId
      })
      .map((clip) => clip.id)
    const previousAssemblyClipIdSet = new Set(previousAssemblyClipIds)
    timelineState.saveToHistory?.()
    if (previousAssemblyClipIds.length > 0) {
      useTimelineStore.setState((state) => {
        const nextTransitions = (state.transitions || []).filter((transition) => (
          !previousAssemblyClipIdSet.has(transition.clipId)
          && !previousAssemblyClipIdSet.has(transition.clipAId)
          && !previousAssemblyClipIdSet.has(transition.clipBId)
        ))
        const selectedTransitionStillExists = nextTransitions.some((transition) => transition.id === state.selectedTransitionId)
        return {
          clips: state.clips.filter((clip) => !previousAssemblyClipIdSet.has(clip.id)),
          transitions: nextTransitions,
          selectedClipIds: state.selectedClipIds.filter((clipId) => !previousAssemblyClipIdSet.has(clipId)),
          selectedTransitionId: selectedTransitionStillExists ? state.selectedTransitionId : null,
        }
      })
    }

    const assembledAt = new Date().toISOString()
    const createdTrackIds = new Set()
    const getOrCreateTrack = (type, name, trackOptions = {}) => {
      let track = useTimelineStore.getState().tracks.find((candidate) => (
        candidate?.type === type && candidate?.name === name
      ))
      if (!track) {
        track = timelineAddTrack(type, { ...trackOptions, name })
        if (track?.id) createdTrackIds.add(track.id)
      }
      return track
    }

    let insertedVideoClips = 0
    let insertedLinkedVideoAudioClips = 0
    const videoTrack = getOrCreateTrack('video', trackName)
    if (!videoTrack) {
      const message = 'Could not create an ad video track on the timeline.'
      setFormError(message)
      return { ok: false, message }
    }
    const linkedVideoAudioTrack = includeLinkedVideoAudio
      ? getOrCreateTrack('audio', linkedVideoAudioTrackName, { channels: 'stereo' })
      : null
    for (const row of rows) {
      const shouldAddLinkedVideoAudio = Boolean(
        linkedVideoAudioTrack
        && row.asset?.audioEnabled !== false
        && row.asset?.hasAudio !== false
      )
      const linkGroupId = shouldAddLinkedVideoAudio
        ? `link-ugc-assembly-${row.asset?.id || 'asset'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        : undefined
      const clip = timelineAddClip(videoTrack.id, row.asset, row.startTime, fps, {
        duration: row.duration,
        saveHistory: false,
        selectAfterAdd: false,
        resolveOverlaps: false,
        ...(linkGroupId ? { linkGroupId } : {}),
        metadata: {
          adTimelineAssembly: {
            mode: AD_TIMELINE_ASSEMBLY_MODE,
            kind: 'video',
            assembledAt,
            workflowId,
            workflowLabel,
            sceneId: row.scene?.id || '',
            shotId: row.shot?.id || '',
            variantKey: row.variant?.key || '',
            assetId: row.asset?.id || '',
            startTime: row.startTime,
            length: row.duration,
          },
        },
      })
      if (clip) {
        insertedVideoClips += 1
        if (shouldAddLinkedVideoAudio) {
          const audioAsset = { ...row.asset, type: 'audio' }
          const audioClip = timelineAddClip(linkedVideoAudioTrack.id, audioAsset, clip.startTime, fps, {
            duration: clip.duration,
            trimStart: clip.trimStart || 0,
            trimEnd: clip.trimEnd,
            saveHistory: false,
            selectAfterAdd: false,
            resolveOverlaps: false,
            linkGroupId,
            metadata: {
              adTimelineAssembly: {
                mode: AD_TIMELINE_ASSEMBLY_MODE,
                kind: 'generated-video-audio',
                assembledAt,
                workflowId,
                workflowLabel,
                sceneId: row.scene?.id || '',
                shotId: row.shot?.id || '',
                variantKey: row.variant?.key || '',
                assetId: row.asset?.id || '',
                startTime: clip.startTime,
                length: clip.duration,
              },
            },
          })
          if (audioClip) insertedLinkedVideoAudioClips += 1
        }
      }
    }

    let insertedAudioClips = 0
    if (yoloAdVoiceoverAsset) {
      const audioTrack = getOrCreateTrack('audio', 'Ad - Voiceover', { channels: 'stereo' })
      const audioDuration = Number(yoloAdVoiceoverAsset?.settings?.duration || yoloAdVoiceoverAsset?.duration || cursor || 0) || undefined
      if (audioTrack) {
        const clip = timelineAddClip(audioTrack.id, yoloAdVoiceoverAsset, 0, fps, {
          duration: audioDuration,
          saveHistory: false,
          selectAfterAdd: false,
          resolveOverlaps: false,
          metadata: {
            adTimelineAssembly: {
              mode: AD_TIMELINE_ASSEMBLY_MODE,
              kind: 'voiceover-audio',
              assembledAt,
              assetId: yoloAdVoiceoverAsset.id,
              startTime: 0,
              length: audioDuration || null,
            },
          },
        })
        if (clip) insertedAudioClips += 1
      }
    }

    const message = [
      `Assembled ${insertedVideoClips} ${workflowLabel} ad video clip${insertedVideoClips === 1 ? '' : 's'}`,
      insertedLinkedVideoAudioClips > 0 ? `${insertedLinkedVideoAudioClips} linked clip audio${insertedLinkedVideoAudioClips === 1 ? '' : 's'}` : '',
      insertedAudioClips > 0 ? 'voiceover audio' : '',
      `in "${timelineResult.timelineName}"`,
      `on ${trackName}`,
      missingRows.length > 0 ? `${missingRows.length} missing/failed shot${missingRows.length === 1 ? '' : 's'} skipped` : '',
    ].filter(Boolean).join(' · ')

    setFormError(null)
    addComfyLog('status', `${message}.`)
    if (createdTrackIds.size > 0) {
      addComfyLog('status', `Created ${createdTrackIds.size} ad timeline track${createdTrackIds.size === 1 ? '' : 's'}.`)
    }
    return {
      ok: true,
      message,
      insertedVideoClips,
      insertedAudioClips,
      insertedLinkedVideoAudioClips,
      missingCount: missingRows.length,
      replacedCount: previousAssemblyClipIds.length,
      timelineName: timelineResult.timelineName,
      trackName,
    }
  }, [
    addComfyLog,
    assets,
    buildYoloMusicPlan,
    isYoloMusicMode,
    resolution.height,
    resolution.width,
    setFormError,
    timelineAddClip,
    timelineAddTrack,
    timelineFps,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloAdBrandName,
    yoloAdLocalVideoWorkflowId,
    yoloAdProductName,
    yoloAdVoiceoverAsset,
    yoloDefaultVideoWorkflowId,
    yoloQueueVariants,
    yoloVideoFps,
  ])

  const handleAssembleMusicVideoTimeline = useCallback(async (options = {}) => {
    if (!isYoloMusicMode) {
      return { ok: false, message: 'Switch to Music Video Creation first.' }
    }
    if (yoloActivePlanIsStale) {
      return { ok: false, message: 'Parse the current director script again before assembling the timeline.' }
    }
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      return { ok: false, message: 'Parse the director script before assembling the timeline.' }
    }
    if (!timelineAddClip || !timelineAddTrack) {
      return { ok: false, message: 'Timeline tools are not ready yet.' }
    }

    let planForAssembly = yoloActivePlan
    let variantsForAssembly = yoloQueueVariants
    const activeScriptContent = yoloMusicActiveAltScript
      ? yoloMusicActiveAltScript.script
      : yoloMusicScript
    if (hasMusicVideoCoverageSectionHeaders(activeScriptContent)) {
      const rebuiltPlan = buildYoloMusicPlan({ target: yoloMusicActiveScriptId || 'master' })
      if (Array.isArray(rebuiltPlan) && rebuiltPlan.length > 0) {
        planForAssembly = rebuiltPlan
        variantsForAssembly = flattenYoloPlanVariants(rebuiltPlan)
        addComfyLog('status', 'Re-read music-video coverage sections before assembling the timeline.')
      }
    }

    // `options.shape` ('wide' or 'tall') is the person's own choice, made next
    // to the button. Without it the current picture size is used, as before.
    const settingWidth = Number(resolution.width) || null
    const settingHeight = Number(resolution.height) || null
    // `options.size` is '720p' or '1080p'; without it the picture size is used.
    const longSide = options?.size === '1080p' ? 1920 : options?.size === '720p' ? 1280 : (Math.max(settingWidth || 0, settingHeight || 0) || null)
    const shortSide = options?.size === '1080p' ? 1080 : options?.size === '720p' ? 720 : (Math.min(settingWidth || 0, settingHeight || 0) || null)
    const timelineResolution = options?.shape === 'tall' && longSide && shortSide
      ? { width: shortSide, height: longSide }
      : options?.shape === 'wide' && longSide && shortSide
        ? { width: longSide, height: shortSide }
        : { width: settingWidth, height: settingHeight }
    const timelineResolutionLabel = timelineResolution.width && timelineResolution.height
      ? `${timelineResolution.width}x${timelineResolution.height}`
      : ''
    const songName = String(yoloMusicAudioAsset?.name || 'Music Video').replace(/\.[a-z0-9]{2,5}$/i, '').trim()
    const requestedTimelineName = String(options?.timelineName || '').trim()
    // `options.cut` is 'ready' for one layer that plays as a finished video;
    // otherwise every pass gets its own layer, to edit by hand. A ready cut is
    // always a timeline of its own, so making one again never mixes two cuts.
    const isReadyCut = options?.cut === 'ready'
    let generatedTimelineName = buildGeneratedEditTimelineName('Music Video', [songName || 'Music Video', timelineResolutionLabel, isReadyCut ? 'ready cut' : ''].filter(Boolean).join(' - '))
    if (isReadyCut) {
      const takenNames = new Set((useProjectStore.getState().currentProject?.timelines || []).map((timeline) => timeline?.name))
      const firstName = generatedTimelineName
      for (let n = 2; takenNames.has(buildGeneratedEditTimelineName(generatedTimelineName)) && n < 100; n += 1) generatedTimelineName = `${firstName} ${n}`
    }
    const timelineResult = await ensureGeneratedEditTimeline({
      name: requestedTimelineName || generatedTimelineName,
      width: timelineResolution.width,
      height: timelineResolution.height,
      fps: Number(yoloVideoFps) || null,
      color: '#3b82f6',
    })
    if (!timelineResult.ok) {
      setFormError(timelineResult.message)
      return timelineResult
    }

    const variantByShotKey = new Map()
    for (const variant of variantsForAssembly || []) {
      const key = `${variant?.sceneId || ''}|${variant?.shotId || ''}`
      if (key !== '|' && !variantByShotKey.has(key)) variantByShotKey.set(key, variant)
    }

    const latestVideoAssetByKey = new Map()
    for (const asset of assets || []) {
      if (asset?.type !== 'video') continue
      if (asset?.yolo?.mode !== 'music' || asset?.yolo?.stage !== 'video') continue
      const keys = [asset?.yolo?.key, asset?.yolo?.variantKey].filter(Boolean)
      if (keys.length === 0) continue
      const assetTime = new Date(asset.createdAt || 0).getTime()
      for (const key of keys) {
        const existing = latestVideoAssetByKey.get(key)
        const existingTime = existing ? new Date(existing.createdAt || 0).getTime() : -1
        if (!existing || assetTime >= existingTime) latestVideoAssetByKey.set(key, asset)
      }
    }

    const fps = Number(useTimelineStore.getState().timelineFps) || Number(timelineFps) || Number(yoloVideoFps) || 24
    const minClipDuration = 1 / Math.max(1, fps)
    const groups = new Map()
    const missingRows = []
    let scannedShots = 0

    for (const scene of planForAssembly) {
      for (const shot of scene?.shots || []) {
        scannedShots += 1
        const variant = variantByShotKey.get(`${scene?.id || ''}|${shot?.id || ''}`) || null
        const videoAsset = variant?.key ? latestVideoAssetByKey.get(variant.key) || null : null
        if (!variant || !videoAsset) {
          missingRows.push({ scene, shot, variant })
          continue
        }

        const coverage = variant.coverage && typeof variant.coverage === 'object'
          ? variant.coverage
          : {
            type: String(shot?.coverageType || scene?.coverageType || '').trim(),
            label: String(shot?.coverageLabel || scene?.coverageLabel || '').trim(),
          }
        const coverageLabel = getMusicVideoTimelineCoverageLabel(coverage, scene?.label || shot?.scriptShotLabel || '')
        const coverageKey = normalizeMusicVideoCoverageTrackKey(`${coverage.type || ''}-${coverageLabel}`)
        const trackName = getMusicVideoTimelineTrackName({ ...coverage, label: coverageLabel })
        const startTime = Math.max(0, Number(shot?.audioStart ?? 0) || 0)
        const requestedDuration = Number(shot?.length ?? shot?.durationSeconds ?? variant?.durationSeconds ?? 0) || 0
        const sourceDuration = Number(videoAsset?.settings?.duration ?? videoAsset?.duration ?? requestedDuration)
        const safeDuration = Math.max(
          minClipDuration,
          Number.isFinite(sourceDuration) && sourceDuration > 0
            ? Math.min(requestedDuration || sourceDuration, sourceDuration)
            : (requestedDuration || 5)
        )

        if (!groups.has(coverageKey)) {
          groups.set(coverageKey, {
            key: coverageKey,
            coverage,
            label: coverageLabel,
            trackName,
            rows: [],
          })
        }
        groups.get(coverageKey).rows.push({
          scene,
          shot,
          variant,
          asset: videoAsset,
          startTime,
          duration: safeDuration,
          sourceDuration: Number.isFinite(sourceDuration) && sourceDuration > 0 ? sourceDuration : safeDuration,
          coverage,
          coverageLabel,
        })
      }
    }

    // On one layer, a clip that runs into the next is cut to end where the next begins.
    for (const group of groups.values()) trimOverlapsOnLayer(group.rows, Math.max(minClipDuration, 0.5))

    // The ready cut: one layer. Each sung line gets one take, and the gaps get
    // shots with nobody singing. See buildReadyCut.
    if (isReadyCut) {
      const everyRow = []
      for (const group of groups.values()) {
        for (const row of group.rows) {
          const coverageType = String(row.coverage?.type || '')
          const shotType = row.shot?.musicShotType || row.variant?.musicShotType || row.asset?.yolo?.shotType || ''
          // The timeline keeps whole frames. Snapping here, before the cut is
          // built, lets it see and close the one-frame holes snapping can open.
          const fileSeconds = Math.max(Number(row.asset?.duration) || 0, row.sourceDuration)
          const startFrame = Math.round(row.startTime * fps)
          const endFrame = Math.max(startFrame + 1, Math.min(Math.round((row.startTime + row.duration) * fps), startFrame + Math.floor(fileSeconds * fps + 1e-6)))
          everyRow.push({
            ...row,
            startTime: startFrame / fps,
            duration: (endFrame - startFrame) / fps,
            role: coverageType === 'performance_pass' ? 'take' : (coverageType === 'main_sequence' || !coverageType ? 'main' : 'fill'),
            sync: Boolean(getMusicVideoShotTypeOption(shotType)?.needsVocalAlignment),
            // How much more the file itself holds after the clip's end.
            spare: Math.max(0, fileSeconds - (endFrame - startFrame) / fps),
          })
        }
      }
      const readyRows = buildReadyCut(everyRow, {
        songDuration: Number(yoloMusicSongDurationSeconds) || 0,
        minDuration: Math.max(minClipDuration, 0.5),
      })
      // A length such as 5.458333333333331 seconds is 131 frames, but the
      // timeline rounds down and would keep 130, leaving one black frame. So
      // each length is set to its whole number of frames, a hair over.
      for (const row of readyRows) row.duration = (Math.round(row.duration * fps) + 0.001) / fps
      groups.clear()
      if (readyRows.length > 0) groups.set('ready-cut', { key: 'ready-cut', coverage: { type: 'ready_cut' }, label: 'Ready cut', trackName: 'MV - Ready cut', rows: readyRows })
    }

    const readyClipCount = Array.from(groups.values()).reduce((sum, group) => sum + group.rows.length, 0)
    if (readyClipCount === 0) {
      return {
        ok: false,
        message: scannedShots > 0
          ? 'No ready music-video clips found yet. Generate at least one video first.'
          : 'No parsed music-video shots found yet.',
        missingCount: missingRows.length,
      }
    }

    const timelineState = useTimelineStore.getState()
    const projectAssetById = new Map((assets || []).filter((asset) => asset?.id).map((asset) => [asset.id, asset]))
    const getMusicVideoClipAssemblyKey = (clip) => {
      const assembly = clip?.metadata?.musicVideoAssembly || null
      const asset = clip?.assetId ? projectAssetById.get(clip.assetId) : null
      const yolo = asset?.yolo || asset?.settings?.yolo || null
      const variantKey = assembly?.variantKey || yolo?.variantKey || yolo?.key || ''
      if (variantKey) return 'variant:' + variantKey
      const sceneId = assembly?.sceneId || yolo?.sceneId || ''
      const shotId = assembly?.shotId || yolo?.shotId || ''
      if (sceneId || shotId) return 'shot:' + sceneId + '|' + shotId
      const assetId = assembly?.assetId || clip?.assetId || ''
      return assetId ? 'asset:' + assetId : ''
    }
    const existingVideoAssemblyKeys = new Set(
      (timelineState.clips || [])
        .filter((clip) => {
          if (clip?.type !== 'video') return false
          const assembly = clip?.metadata?.musicVideoAssembly || null
          if (assembly?.mode === MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE && assembly?.kind === 'video') return true
          const asset = clip?.assetId ? projectAssetById.get(clip.assetId) : null
          const yolo = asset?.yolo || asset?.settings?.yolo || null
          return yolo?.mode === 'music' && yolo?.stage === 'video'
        })
        .map(getMusicVideoClipAssemblyKey)
        .filter(Boolean)
    )
    const initialExistingVideoAssemblyCount = existingVideoAssemblyKeys.size
    const existingSongAudio = (timelineState.clips || []).some((clip) => (
      clip?.metadata?.musicVideoAssembly?.mode === MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE
      && clip?.metadata?.musicVideoAssembly?.kind === 'song-audio'
    ))
    timelineState.saveToHistory?.()

    const assembledAt = new Date().toISOString()
    const createdTrackIds = new Set()
    const getOrCreateTrack = (type, name, options = {}) => {
      let track = useTimelineStore.getState().tracks.find((candidate) => (
        candidate?.type === type && candidate?.name === name
      ))
      if (!track) {
        track = timelineAddTrack(type, { ...options, name })
        if (track?.id) createdTrackIds.add(track.id)
      }
      return track
    }

    let insertedVideoClips = 0
    for (const group of groups.values()) {
      const track = getOrCreateTrack('video', group.trackName)
      if (!track) continue
      for (const row of group.rows) {
        const rowAssemblyKey = row.variant?.key
          ? 'variant:' + row.variant.key
          : (row.scene?.id || row.shot?.id
            ? 'shot:' + (row.scene?.id || '') + '|' + (row.shot?.id || '')
            : (row.asset?.id ? 'asset:' + row.asset.id : ''))
        if (rowAssemblyKey && existingVideoAssemblyKeys.has(rowAssemblyKey)) continue
        const shotType = row.shot?.musicShotType || row.variant?.musicShotType || row.asset?.yolo?.shotType || ''
        const shotTypeOption = getMusicVideoShotTypeOption(shotType)
        const syncLock = shotTypeOption?.needsVocalAlignment ? {
          source: 'music-video',
          reason: 'song-sync',
          startTime: row.startTime,
          audioStart: row.startTime,
          duration: row.duration,
          length: row.duration,
          shotType,
          sceneId: row.scene?.id || '',
          shotId: row.shot?.id || '',
          variantKey: row.variant?.key || row.asset?.yolo?.variantKey || '',
        } : null
        const clip = timelineAddClip(track.id, row.asset, row.startTime, fps, {
          duration: row.duration,
          saveHistory: false,
          selectAfterAdd: false,
          resolveOverlaps: false,
          ...(syncLock ? { syncLock } : {}),
          metadata: {
            musicVideoAssembly: {
              mode: MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE,
              kind: 'video',
              assembledAt,
              coverageType: String(row.coverage?.type || ''),
              coverageLabel: row.coverageLabel,
              sceneId: row.scene?.id || '',
              shotId: row.shot?.id || '',
              variantKey: row.variant?.key || '',
              assetId: row.asset?.id || '',
              audioStart: row.startTime,
              length: row.duration,
            },
          },
        })
        if (clip) {
          insertedVideoClips += 1
          if (rowAssemblyKey) existingVideoAssemblyKeys.add(rowAssemblyKey)
        }
      }
    }

    let insertedAudioClips = 0
    if (yoloMusicAudioAsset && !existingSongAudio) {
      const audioTrack = getOrCreateTrack('audio', 'MV - Song', { channels: 'stereo' })
      const audioDuration = Number(yoloMusicSongDurationSeconds || yoloMusicAudioAsset?.settings?.duration || yoloMusicAudioAsset?.duration || 0) || undefined
      if (audioTrack) {
        const clip = timelineAddClip(audioTrack.id, yoloMusicAudioAsset, 0, fps, {
          duration: audioDuration,
          saveHistory: false,
          selectAfterAdd: false,
          resolveOverlaps: false,
          metadata: {
            musicVideoAssembly: {
              mode: MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE,
              kind: 'song-audio',
              assembledAt,
              assetId: yoloMusicAudioAsset.id,
              audioStart: 0,
              length: audioDuration || null,
            },
          },
        })
        if (clip) insertedAudioClips += 1
      }
    }

    const message = [
      `Assembled ${insertedVideoClips} video clip${insertedVideoClips === 1 ? '' : 's'}`,
      insertedAudioClips > 0 ? 'song audio' : '',
      `in "${timelineResult.timelineName}"`,
      isReadyCut ? 'on one layer, ready to play' : `on ${groups.size} coverage track${groups.size === 1 ? '' : 's'}`,
      initialExistingVideoAssemblyCount > 0 ? `${initialExistingVideoAssemblyCount} existing clip${initialExistingVideoAssemblyCount === 1 ? '' : 's'} kept` : '',
      missingRows.length > 0 ? `${missingRows.length} missing/failed shot${missingRows.length === 1 ? '' : 's'} skipped` : '',
    ].filter(Boolean).join(' · ')

    setFormError(null)
    addComfyLog('status', `${message}.`)
    if (createdTrackIds.size > 0) {
      addComfyLog('status', `Created ${createdTrackIds.size} music-video timeline track${createdTrackIds.size === 1 ? '' : 's'}.`)
    }
    return {
      ok: true,
      message,
      insertedVideoClips,
      insertedAudioClips,
      missingCount: missingRows.length,
      replacedCount: 0,
      keptExistingClipCount: initialExistingVideoAssemblyCount,
      timelineName: timelineResult.timelineName,
      trackCount: groups.size,
    }
  }, [
    addComfyLog,
    assets,
    isYoloMusicMode,
    resolution.height,
    resolution.width,
    setFormError,
    timelineAddClip,
    timelineAddTrack,
    timelineFps,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloMusicActiveAltScript,
    yoloMusicActiveScriptId,
    yoloMusicAudioAsset,
    yoloMusicScript,
    yoloMusicSongDurationSeconds,
    yoloQueueVariants,
    yoloVideoFps,
  ])

  const handleMusicStyleCardApply = useCallback((notes) => {
    const snippet = String(notes || '').trim()
    if (!snippet) return
    setYoloMusicStyleNotes((current) => {
      const existing = String(current || '').trim()
      if (!existing) return snippet
      if (existing.includes(snippet)) return existing
      return `${existing}\n${snippet}`
    })
  }, [])

  const handleMusicAltScriptDelete = useCallback((slotId) => {
    const target = yoloMusicAltScripts.find((entry) => entry.id === slotId)
    if (!target) return
    const hasContent = Boolean(String(target.script || '').trim())
    // Only prompt for confirmation when the user would lose pasted work.
    // Empty slots delete silently since they were likely created by an
    // accidental click and are costless to recreate.
    if (hasContent && !window.confirm(`Delete "${target.label}"? This cannot be undone.`)) {
      return
    }
    setYoloMusicAltScripts((prev) => prev.filter((entry) => entry.id !== slotId))
    setYoloMusicActiveScriptId((currentId) => (currentId === slotId ? null : currentId))
  }, [yoloMusicAltScripts])

  const queueYoloStoryboardVariants = useCallback(async (variants, options = {}) => {
    const {
      allowExistingDoneKeys = false,
      skipConfirm = false,
      skipMixedWorkflowConfirm = false,
      sourceLabel = `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel.toLowerCase()} keyframe pass`,
      productAssetIdOverride = undefined,
      modelAssetIdOverride = undefined,
      resolutionOverride = null,
      storyboardWorkflowIdOverride = '',
      storyboardReferenceAssetIdsOverride = [],
    } = options

    const effectiveStoryboardWorkflowId = String(storyboardWorkflowIdOverride || yoloStoryboardWorkflowId || '').trim()
    const normalizedStoryboardReferenceAssetIds = Array.from(new Set(
      (Array.isArray(storyboardReferenceAssetIdsOverride) ? storyboardReferenceAssetIdsOverride : [])
        .map((assetId) => String(assetId || '').trim())
        .filter(Boolean)
    ))
    if (!Array.isArray(variants) || variants.length === 0) {
      setFormError('No queueable shots. Build a plan first.')
      return 0
    }

    const existingKeys = getExistingYoloStageKeys('storyboard')
    const activeStoryboardKeys = new Set(
      generationQueue
        .filter((job) => (
          job?.yolo?.stage === 'storyboard' &&
          NON_TERMINAL_JOB_STATUSES.includes(job.status) &&
          job?.yolo?.key
        ))
        .map((job) => job.yolo.key)
    )
    const variantsToQueue = variants.filter((variant) => {
      if (!variant?.key) return false
      if (activeStoryboardKeys.has(variant.key)) return false
      if (!allowExistingDoneKeys && existingKeys.has(variant.key)) return false
      return true
    })

    if (variantsToQueue.length === 0) {
      setFormError(
        allowExistingDoneKeys
          ? 'Selected shot is already queued/running. Wait for it to finish, then try again.'
          : 'All selected keyframe variants are already in this queue/run.'
      )
      return 0
    }

    const extractNumericId = (value, fallback = 1) => {
      const match = String(value || '').match(/\d+/)
      const parsed = match ? Number(match[0]) : fallback
      return Number.isFinite(parsed) ? parsed : fallback
    }
    const usesModelProductStoryboardWorkflow = effectiveStoryboardWorkflowId === 'image-edit-model-product'
    const usesGptImage2UgcStoryboardWorkflow = effectiveStoryboardWorkflowId === GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID
    const usesCustomAdStoryboardWorkflow = !isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID
    const usesQwenMusicStoryboardWorkflow = isYoloMusicMode && effectiveStoryboardWorkflowId === 'image-edit'
    const usesCustomMusicStoryboardWorkflow = isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    const usesCustomStoryboardWorkflow = usesCustomMusicStoryboardWorkflow || usesCustomAdStoryboardWorkflow
    const customMusicRequiresInputImage = usesCustomMusicStoryboardWorkflow
      && Boolean(yoloMusicCustomKeyframeValidation?.endpoints?.inputImage)
    const usesKleinMusicStoryboardWorkflow = isYoloMusicMode && effectiveStoryboardWorkflowId === FLUX2_KLEIN_WORKFLOW_ID
    const usesReferenceMusicStoryboardWorkflow = usesQwenMusicStoryboardWorkflow || usesKleinMusicStoryboardWorkflow || customMusicRequiresInputImage
    const musicImageAssetById = new Map(
      (assets || [])
        .filter((asset) => asset?.type === 'image')
        .map((asset) => [asset.id, asset])
    )
    const findExistingMusicImageAssetId = (ids = []) => {
      for (const assetId of ids) {
        if (assetId && musicImageAssetById.has(assetId)) return assetId
      }
      return null
    }
    const defaultMusicReferenceAssetId = findExistingMusicImageAssetId([
      ...yoloMusicResolvedCast.map((entry) => entry?.assetId),
      yoloMusicArtistAsset?.id,
    ])
    const getMusicVariantShotTypeOption = (variant) => {
      const rawShotType = String(variant?.musicShotType || variant?.shotType || '').trim()
      const resolvedShotType = resolveMusicVideoShotTypeFromText(rawShotType)
      if (resolvedShotType) return getMusicVideoShotTypeOption(resolvedShotType)
      const coverageText = [
        variant?.coverage?.type,
        variant?.coverage?.label,
      ].filter(Boolean).join(' ')
      if (/\b(?:b[_\s-]?roll|cutaway|environment|detail|insert)\b/i.test(coverageText)) {
        return getMusicVideoShotTypeOption('b_roll')
      }
      // Legacy persisted plans may not have musicShotType; preserve their old
      // performance-oriented behavior instead of silently dropping references.
      return getMusicVideoShotTypeOption('performance')
    }
    const shouldUseDefaultMusicPerformerReference = (variant) => (
      Boolean(getMusicVariantShotTypeOption(variant)?.needsVocalAlignment)
    )
    const resolveQwenMusicStoryboardReferences = (variant) => {
      const resolvedArtistAssetIds = Array.isArray(variant?.resolvedArtistAssetIds)
        ? variant.resolvedArtistAssetIds.filter(Boolean)
        : []
      const primaryAssetId = findExistingMusicImageAssetId([
        ...resolvedArtistAssetIds,
        ...(shouldUseDefaultMusicPerformerReference(variant) ? [defaultMusicReferenceAssetId] : []),
      ])
      const secondaryAssetId = findExistingMusicImageAssetId(
        resolvedArtistAssetIds.filter((assetId) => assetId !== primaryAssetId)
      )
      return { primaryAssetId, secondaryAssetId }
    }
    let variantsForJobs = variantsToQueue
    // Shots with nobody in them have no reference. Qwen cannot make those, so
    // they fall back to Z-Image Turbo; klein makes them itself.
    const fallbackWorkflowId = usesKleinMusicStoryboardWorkflow ? FLUX2_KLEIN_WORKFLOW_ID : 'z-image-turbo'
    const fallbackVariantKeys = new Set()
    const customPromptOnlyVariantKeys = new Set()
    let skippedPerformerReferenceCount = 0
    let skippedFallbackUnavailableCount = 0
    if (usesReferenceMusicStoryboardWorkflow) {
      const missingReferenceVariants = variantsToQueue.filter((variant) => (
        !resolveQwenMusicStoryboardReferences(variant).primaryAssetId
      ))
      if (missingReferenceVariants.length > 0) {
        const missingPerformerReferenceKeys = new Set()
        for (const variant of missingReferenceVariants) {
          if (shouldUseDefaultMusicPerformerReference(variant)) {
            missingPerformerReferenceKeys.add(variant.key)
          } else if (usesCustomMusicStoryboardWorkflow && yoloMusicCustomRunsWithoutPicture) {
            // The person's own workflow accepts its picture as an extra, so it
            // makes the shots with nobody in them itself.
            customPromptOnlyVariantKeys.add(variant.key)
          } else {
            fallbackVariantKeys.add(variant.key)
          }
        }
        skippedPerformerReferenceCount = missingPerformerReferenceKeys.size
        variantsForJobs = variantsToQueue.filter((variant) => !missingPerformerReferenceKeys.has(variant.key))
      }
    }
    if (fallbackVariantKeys.size > 0) {
      const fallbackDepsOk = await validateDependenciesForQueue(
        [fallbackWorkflowId],
        `${sourceLabel} prompt-only b-roll fallback`
      )
      if (!fallbackDepsOk) {
        skippedFallbackUnavailableCount = fallbackVariantKeys.size
        variantsForJobs = variantsForJobs.filter((variant) => !fallbackVariantKeys.has(variant.key))
        fallbackVariantKeys.clear()
      }
    }
    if (variantsForJobs.length === 0) {
      const selectedWorkflowName = usesCustomMusicStoryboardWorkflow
        ? (yoloMusicCustomKeyframeWorkflow?.name || 'Custom keyframe workflow')
        : (getWorkflowDisplayLabel(effectiveStoryboardWorkflowId) || effectiveStoryboardWorkflowId)
      setFormError(
        skippedFallbackUnavailableCount > 0
          ? `${selectedWorkflowName} keyframes need an input image, and the local Z-Image Turbo prompt-only b-roll fallback is not available. Check its Workflow Setup requirements.`
          : `${selectedWorkflowName} keyframes need an input image. No queueable shots have a usable cast/reference image.`
      )
      return 0
    }
    let confirmed = true
    if (fallbackVariantKeys.size > 0 && !skipMixedWorkflowConfirm && !usesKleinMusicStoryboardWorkflow) {
      const selectedWorkflowName = usesCustomMusicStoryboardWorkflow
        ? (yoloMusicCustomKeyframeWorkflow?.name || 'Custom keyframe workflow')
        : (getWorkflowDisplayLabel(effectiveStoryboardWorkflowId) || effectiveStoryboardWorkflowId)
      const selectedWorkflowCount = variantsForJobs.length - fallbackVariantKeys.size
      confirmed = await requestConfirm({
        title: 'Mixed keyframe workflows',
        message: [
          `${selectedWorkflowCount} keyframe${selectedWorkflowCount === 1 ? '' : 's'} will use ${selectedWorkflowName}.`,
          `${fallbackVariantKeys.size} reference-free b-roll keyframe${fallbackVariantKeys.size === 1 ? '' : 's'} will use local Z-Image Turbo because ${selectedWorkflowName} needs an input image.`,
          skippedPerformerReferenceCount > 0
            ? `${skippedPerformerReferenceCount} performer shot${skippedPerformerReferenceCount === 1 ? '' : 's'} without a cast/reference image will be skipped.`
            : '',
        ].filter(Boolean).join('\n\n'),
        confirmLabel: 'Queue keyframes',
        cancelLabel: 'Cancel',
        tone: 'primary',
      })
    } else if (!skipConfirm) {
      confirmed = await confirmLargeQueueBatch(variantsForJobs.length, 'keyframe')
    }
    if (!confirmed) {
      setFormError('Queue cancelled')
      return 0
    }
    if (usesGptImage2UgcStoryboardWorkflow && normalizedStoryboardReferenceAssetIds.length === 0) {
      setFormError('GPT Image 2 UGC keyframes need at least one creator, product, or environment reference image.')
      return 0
    }
    const effectiveAdProductAsset = productAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === productAssetIdOverride) || null)
      : yoloAdProductAsset
    const effectiveAdModelAsset = modelAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === modelAssetIdOverride) || null)
      : yoloAdModelAsset
    const adStoryboardInputAsset = usesModelProductStoryboardWorkflow || usesCustomAdStoryboardWorkflow
      ? (effectiveAdModelAsset || effectiveAdProductAsset || null)
      : null
    const storyboardResolution = {
      width: Number(resolutionOverride?.width) || effectiveImageResolution.width,
      height: Number(resolutionOverride?.height) || effectiveImageResolution.height,
    }
    const jobs = variantsForJobs.map((variant, index) => {
      const sceneNum = extractNumericId(variant.sceneId, index + 1)
      const shotNum = extractNumericId(variant.shotId, 1)
      const angleNum = extractNumericId(variant.angle, 1)
      const takeNum = extractNumericId(variant.take, 1)
      // Keep consistency behavior, but ensure each take gets a distinct seed.
      const strictSeed = Number(seed) + (sceneNum * 1000) + (shotNum * 10) + takeNum
      const mediumSeed = Number(seed) + (sceneNum * 100000) + (shotNum * 1000) + (angleNum * 100) + (takeNum * 10)
      const softSeed = Number(seed) + index + 1
      const storyboardSeed = (
        yoloAdConsistency === 'strict'
          ? strictSeed
          : yoloAdConsistency === 'medium'
            ? mediumSeed
            : softSeed
      )
      // Remaking a shot that already has a picture must give a new picture.
      // The planned seed is the same every time, and local models then return
      // the identical image, so the card looked as if nothing had happened.
      const alreadyHasPicture = assets.some((asset) => (
        asset?.type === 'image' && asset?.yolo?.stage === 'storyboard' && asset?.yolo?.key === variant.key
      ))
      const jobSeed = alreadyHasPicture ? storyboardSeed + 1 + Math.floor(Math.random() * 1000000000) : storyboardSeed
      const usesPromptOnlyFallback = fallbackVariantKeys.has(variant.key)
      const jobWorkflowId = usesPromptOnlyFallback ? fallbackWorkflowId : effectiveStoryboardWorkflowId
      const variantUsesReferenceMusicWorkflow = usesReferenceMusicStoryboardWorkflow && !usesPromptOnlyFallback
      const qwenMusicReferences = variantUsesReferenceMusicWorkflow
        ? resolveQwenMusicStoryboardReferences(variant)
        : { primaryAssetId: null, secondaryAssetId: null }
      const shouldUseDefaultMusicReference = shouldUseDefaultMusicPerformerReference(variant)
      const usesNanoBananaMusicOverride = isYoloMusicMode &&
        ['nano-banana-2', 'nano-banana-pro'].includes(jobWorkflowId) &&
        Boolean(variant?.nanoBananaReferenceOverride?.enabled)
      const nanoBananaOverrideAssetIds = usesNanoBananaMusicOverride
        ? (Array.isArray(variant?.nanoBananaReferenceOverride?.assetIds)
            ? variant.nanoBananaReferenceOverride.assetIds.filter((assetId) => musicImageAssetById.has(assetId)).slice(0, 2)
            : [])
        : []
      const musicReferenceAssetId1 = isYoloMusicMode
        ? (
          variantUsesReferenceMusicWorkflow
            ? qwenMusicReferences.primaryAssetId
            : usesNanoBananaMusicOverride
              ? (nanoBananaOverrideAssetIds[0] || null)
            : (variant.resolvedArtistAssetIds?.[0] || (shouldUseDefaultMusicReference ? yoloMusicArtistAsset?.id : null) || null)
        )
        : null
      const musicReferenceAssetId2 = isYoloMusicMode
        ? (
          variantUsesReferenceMusicWorkflow
            ? qwenMusicReferences.secondaryAssetId
            : usesNanoBananaMusicOverride
              ? (nanoBananaOverrideAssetIds[1] || null)
            : (variant.resolvedArtistAssetIds?.[1] || null)
        )
        : null
      const musicInputAsset = variantUsesReferenceMusicWorkflow && musicReferenceAssetId1
        ? (musicImageAssetById.get(musicReferenceAssetId1) || null)
        : null
      const storyboardInputAsset = usesModelProductStoryboardWorkflow || usesCustomAdStoryboardWorkflow
        ? adStoryboardInputAsset
        : musicInputAsset
      const storyboardReferenceAssetId1 = isYoloMusicMode
        ? (variantUsesReferenceMusicWorkflow ? musicReferenceAssetId2 : musicReferenceAssetId1)
        : (effectiveAdProductAsset?.id || null)
      const storyboardReferenceAssetId2 = isYoloMusicMode
        ? (variantUsesReferenceMusicWorkflow ? null : musicReferenceAssetId2)
        : (effectiveAdModelAsset?.id || null)
      const storyboardAssetFieldIds = usesGptImage2UgcStoryboardWorkflow
        ? normalizedStoryboardReferenceAssetIds.slice(0, 3).reduce((acc, assetId, refIndex) => {
            acc[`referenceImage${refIndex + 1}`] = assetId
            return acc
          }, {})
        : {}
      const storyboardPrompt = usesPromptOnlyFallback || customPromptOnlyVariantKeys.has(variant.key)
        ? buildPromptOnlyBrollFallbackPrompt(variant)
        : (variant.storyboardPrompt || variant.prompt)
      return createQueuedJob({
        category: 'image',
        workflowId: jobWorkflowId,
        workflowLabel: usesPromptOnlyFallback && !usesKleinMusicStoryboardWorkflow
          ? `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel} Keyframe (Z-Image Turbo b-roll fallback)`
          : usesCustomStoryboardWorkflow
          ? `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel} Keyframe (${usesCustomAdStoryboardWorkflow ? (yoloAdCustomKeyframeWorkflow?.name || 'Custom Workflow') : (yoloMusicCustomKeyframeWorkflow?.name || 'Custom Workflow')})`
          : `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel} Keyframe (${effectiveStoryboardWorkflowId})`,
        needsImage: Boolean(storyboardInputAsset),
        inputAssetType: storyboardInputAsset ? 'image' : null,
        prompt: storyboardPrompt,
        seed: jobSeed,
        resolution: storyboardResolution,
        inputAssetId: storyboardInputAsset?.id || null,
        inputAssetName: storyboardInputAsset?.name || '',
        inputFromTimelineFrame: false,
        // Music mode routes resolved cast refs from Artist: overrides and
        // lyric [Name] tags. Qwen uses the first cast image as the primary
        // edit input, so only additional cast images go into reference slots.
        referenceAssetId1: storyboardReferenceAssetId1,
        referenceAssetId2: storyboardReferenceAssetId2,
        placeAssetId: isYoloMusicMode && jobWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
          ? (variant.placeAssetId || null)
          : null,
        ...(Object.keys(storyboardAssetFieldIds).length > 0 ? { assetFieldIds: storyboardAssetFieldIds } : {}),
        directorLabel: yoloQueueNameLabel,
        customWorkflow: usesCustomStoryboardWorkflow && !usesPromptOnlyFallback
          ? {
              name: usesCustomAdStoryboardWorkflow
                ? (yoloAdCustomKeyframeWorkflow?.name || 'Custom Workflow')
                : (yoloMusicCustomKeyframeWorkflow?.name || 'Custom Workflow'),
              jsonText: usesCustomAdStoryboardWorkflow
                ? (yoloAdCustomKeyframeWorkflow?.jsonText || '')
                : (yoloMusicCustomKeyframeWorkflow?.jsonText || ''),
              requiresInputImage: usesCustomMusicStoryboardWorkflow
                ? customMusicRequiresInputImage && !customPromptOnlyVariantKeys.has(variant.key)
                : Boolean(storyboardInputAsset),
            }
          : null,
        yolo: {
          mode: yoloModeKey,
          stage: 'storyboard',
          key: variant.key,
          sceneId: variant.sceneId,
          shotId: variant.shotId,
          angle: variant.angle,
          take: variant.take,
          durationSeconds: variant.durationSeconds,
          adBeat: !isYoloMusicMode ? (variant.adBeat || '') : '',
          productMode: !isYoloMusicMode ? (variant.productMode || '') : '',
          talentMode: !isYoloMusicMode ? (variant.talentMode || '') : '',
          textOverlay: !isYoloMusicMode ? (variant.textOverlay || '') : '',
          endCard: !isYoloMusicMode ? (variant.endCard || '') : '',
          dialogue: !isYoloMusicMode ? (variant.dialogue || '') : '',
          profile: isYoloMusicMode ? yoloMusicQualityProfile : yoloNormalizedAdStoryboardTier,
          profileRuntime: !isYoloMusicMode ? yoloStoryboardProfileRuntime : null,
          referenceConsistency: !isYoloMusicMode ? yoloAdConsistency : null,
          // Origin pass (music mode only). flattenYoloPlanVariants threads this
          // through from the scene; the importer writes it onto the asset so
          // the UI can show a pass badge and future filters can group by pass.
          pass: (isYoloMusicMode && variant?.pass && typeof variant.pass === 'object') ? variant.pass : null,
          coverage: (isYoloMusicMode && variant?.coverage && typeof variant.coverage === 'object') ? variant.coverage : null,
          storyboardWorkflowId: jobWorkflowId,
          requestedStoryboardWorkflowId: usesPromptOnlyFallback ? effectiveStoryboardWorkflowId : null,
          storyboardFallbackReason: usesPromptOnlyFallback ? 'reference-free-broll' : null,
        },
      })
    })

    setGenerationQueue(prev => [...prev, ...jobs])
    setFormError(null)
    addComfyLog('status', `${sourceLabel} queued: ${jobs.length} job${jobs.length === 1 ? '' : 's'}`)
    if (fallbackVariantKeys.size > 0) {
      addComfyLog(
        'warning',
        `${fallbackVariantKeys.size} reference-free b-roll keyframe${fallbackVariantKeys.size === 1 ? '' : 's'} routed to local Z-Image Turbo.`
      )
    }
    if (skippedPerformerReferenceCount > 0) {
      addComfyLog(
        'warning',
        `${skippedPerformerReferenceCount} performer keyframe${skippedPerformerReferenceCount === 1 ? '' : 's'} skipped because no cast/reference image was available.`
      )
    }
    if (skippedFallbackUnavailableCount > 0) {
      addComfyLog(
        'warning',
        `${skippedFallbackUnavailableCount} reference-free b-roll keyframe${skippedFallbackUnavailableCount === 1 ? '' : 's'} skipped because the local Z-Image Turbo fallback is not available.`
      )
    }
    return jobs.length
  }, [
    addComfyLog,
    yoloMusicCustomRunsWithoutPicture,
    confirmLargeQueueBatch,
    createQueuedJob,
    generationQueue,
    getExistingYoloStageKeys,
    isYoloMusicMode,
    negativePrompt,
    requestConfirm,
    seed,
    assets,
    validateDependenciesForQueue,
    yoloAdConsistency,
    yoloAdCustomKeyframeWorkflow,
    yoloAdModelAsset,
    yoloAdModelAsset?.id,
    effectiveImageResolution.height,
    effectiveImageResolution.width,
    yoloMusicArtistAsset,
    yoloMusicArtistAsset?.id,
    yoloMusicCustomKeyframeWorkflow,
    yoloMusicCustomKeyframeValidation,
    yoloMusicResolvedCast,
    yoloMusicResolvedPlaces,
    yoloMusicQualityProfile,
    yoloNormalizedAdStoryboardTier,
    yoloAdProductAsset,
    yoloAdProductAsset?.id,
    yoloModeKey,
    yoloModeLabel,
    yoloStoryboardProfileRuntime,
    yoloStoryboardWorkflowId,
    yoloQueueNameLabel,
  ])

  const handleQueueYoloStoryboards = useCallback(async (options = {}) => {
    const {
      planOverride = null,
      skipStaleCheck = false,
      skipConfirm = false,
      sourceLabel = `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel.toLowerCase()} keyframe pass`,
      allowExistingDoneKeys = false,
      productAssetIdOverride = undefined,
      modelAssetIdOverride = undefined,
      resolutionOverride = null,
      storyboardWorkflowIdOverride = '',
      storyboardReferenceAssetIdsOverride = [],
    } = options || {}
    const effectiveStoryboardWorkflowId = String(storyboardWorkflowIdOverride || yoloStoryboardWorkflowId || '').trim()
    const effectiveStoryboardSupportsReferenceAnchors = STORYBOARD_REFERENCE_WORKFLOW_IDS.has(effectiveStoryboardWorkflowId)
    if (!isConnected) {
      setFormError('ComfyUI is not connected yet. Start ComfyUI, then queue keyframes.')
      return 0
    }
    if (yoloActivePlanIsStale && !skipStaleCheck) {
      setFormError('Director plan is out of date. Click Build Plan again to apply the current script, references, and style settings.')
      setDirectorSubTab('plan-script')
      return 0
    }
    const effectiveProductAsset = productAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === productAssetIdOverride) || null)
      : yoloAdProductAsset
    const effectiveModelAsset = modelAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === modelAssetIdOverride) || null)
      : yoloAdModelAsset
    if (
      !isYoloMusicMode &&
      ['image-edit-model-product', 'seedream-5-lite-image-edit'].includes(effectiveStoryboardWorkflowId) &&
      !effectiveModelAsset &&
      !effectiveProductAsset
    ) {
      setFormError('Selected keyframe workflow needs at least a model or product reference image.')
      return 0
    }
    if (
      !isYoloMusicMode &&
      yoloAdHasReferenceAnchors &&
      !effectiveStoryboardSupportsReferenceAnchors
    ) {
      setFormError(`Product/model references are not supported by ${getWorkflowDisplayLabel(effectiveStoryboardWorkflowId)} keyframes.`)
      return 0
    }
    const usesCustomMusicKeyframes = isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    const usesCustomAdKeyframes = !isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID
    const usesCustomKeyframes = usesCustomMusicKeyframes || usesCustomAdKeyframes
    const customKeyframeValidation = usesCustomAdKeyframes ? yoloAdCustomKeyframeValidation : yoloMusicCustomKeyframeValidation
    if (usesCustomKeyframes && !customKeyframeValidation.ok) {
      setFormError(customKeyframeValidation.message || 'Load and validate a custom keyframe workflow before queueing.')
      return 0
    }
    if (!usesCustomKeyframes) {
      const depsOk = await validateDependenciesForQueue(
        [effectiveStoryboardWorkflowId],
        sourceLabel
      )
      if (!depsOk) return 0
    }

    const planToUse = Array.isArray(planOverride) && planOverride.length > 0
      ? planOverride
      : (yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan())
    if (!planToUse) return 0

    const variants = flattenYoloPlanVariants(planToUse)
    return await queueYoloStoryboardVariants(variants, {
      allowExistingDoneKeys,
      skipConfirm,
      sourceLabel,
      productAssetIdOverride,
      modelAssetIdOverride,
      resolutionOverride,
      storyboardWorkflowIdOverride: effectiveStoryboardWorkflowId,
      storyboardReferenceAssetIdsOverride,
    })
  }, [
    assets,
    buildActiveYoloPlan,
    isConnected,
    isYoloMusicMode,
    queueYoloStoryboardVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloAdCustomKeyframeValidation,
    yoloMusicCustomKeyframeValidation,
    yoloActivePlan,
    yoloAdModelAsset,
    yoloAdHasReferenceAnchors,
    yoloAdProductAsset,
    yoloStoryboardSupportsReferenceAnchors,
    yoloStoryboardWorkflowId,
    yoloModeLabel,
  ])

  const handleQueueYoloShotStoryboard = useCallback(async (sceneId, shotId, options = {}) => {
    const {
      resolutionOverride = null,
      productAssetIdOverride = undefined,
      modelAssetIdOverride = undefined,
      storyboardWorkflowIdOverride = '',
      storyboardReferenceAssetIdsOverride = [],
      skipMixedWorkflowConfirm = false,
    } = options || {}
    const effectiveStoryboardWorkflowId = String(storyboardWorkflowIdOverride || yoloStoryboardWorkflowId || '').trim()
    const effectiveStoryboardSupportsReferenceAnchors = STORYBOARD_REFERENCE_WORKFLOW_IDS.has(effectiveStoryboardWorkflowId)
    const effectiveProductAsset = productAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === productAssetIdOverride) || null)
      : yoloAdProductAsset
    const effectiveModelAsset = modelAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === modelAssetIdOverride) || null)
      : yoloAdModelAsset
    if (!isConnected) return
    if (yoloActivePlanIsStale) {
      setFormError('Director plan is out of date. Click Build Plan again before re-rendering keyframes.')
      setDirectorSubTab('plan-script')
      return
    }
    if (
      !isYoloMusicMode &&
      yoloAdHasReferenceAnchors &&
      !effectiveStoryboardSupportsReferenceAnchors
    ) {
      setFormError(`Product/model references are not supported by ${getWorkflowDisplayLabel(effectiveStoryboardWorkflowId)} keyframes.`)
      return
    }
    if (
      !isYoloMusicMode &&
      ['image-edit-model-product', 'seedream-5-lite-image-edit'].includes(effectiveStoryboardWorkflowId) &&
      !effectiveModelAsset &&
      !effectiveProductAsset
    ) {
      setFormError('Selected keyframe workflow needs at least a model or product reference image.')
      return
    }
    const usesCustomMusicKeyframes = isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    const usesCustomAdKeyframes = !isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID
    const usesCustomKeyframes = usesCustomMusicKeyframes || usesCustomAdKeyframes
    const customKeyframeValidation = usesCustomAdKeyframes ? yoloAdCustomKeyframeValidation : yoloMusicCustomKeyframeValidation
    if (usesCustomKeyframes && !customKeyframeValidation.ok) {
      setFormError(customKeyframeValidation.message || 'Load and validate a custom keyframe workflow before queueing.')
      return
    }
    if (!usesCustomKeyframes) {
      const depsOk = await validateDependenciesForQueue(
        [effectiveStoryboardWorkflowId],
        `keyframe re-render for ${sceneId} ${shotId}`
      )
      if (!depsOk) return
    }

    const planToUse = yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan()
    if (!planToUse) return

    const variants = flattenYoloPlanVariants(planToUse)
      .filter((variant) => variant.sceneId === sceneId && variant.shotId === shotId)
    if (variants.length === 0) {
      setFormError(`No keyframe variants found for ${sceneId} ${shotId}.`)
      return
    }

    return await queueYoloStoryboardVariants(variants, {
      allowExistingDoneKeys: true,
      skipConfirm: true,
      skipMixedWorkflowConfirm,
      sourceLabel: `Queued keyframe re-render for ${sceneId} ${shotId}`,
      resolutionOverride,
      productAssetIdOverride,
      modelAssetIdOverride,
      storyboardWorkflowIdOverride: effectiveStoryboardWorkflowId,
      storyboardReferenceAssetIdsOverride,
    })
  }, [
    assets,
    buildActiveYoloPlan,
    isConnected,
    isYoloMusicMode,
    queueYoloStoryboardVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloAdCustomKeyframeValidation,
    yoloMusicCustomKeyframeValidation,
    yoloActivePlan,
    yoloAdHasReferenceAnchors,
    yoloAdModelAsset,
    yoloAdProductAsset,
    yoloStoryboardSupportsReferenceAnchors,
    yoloStoryboardWorkflowId,
  ])

  const buildMcpMusicVideoKeyframeReport = useCallback((sceneId, shotId) => {
    const targetSceneId = String(sceneId || '').trim()
    const targetShotId = String(shotId || '').trim()
    if (!targetSceneId || !targetShotId) {
      throw new Error('Both sceneId and shotId are required.')
    }
    if (!isYoloMusicMode) {
      throw new Error('Open the Music Video workflow in Director before inspecting a Step 4 keyframe.')
    }
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      throw new Error('The Music Video workflow does not have a parsed director script yet.')
    }

    const scene = yoloActivePlan.find((entry) => String(entry?.id || '') === targetSceneId)
    const shot = scene?.shots?.find((entry) => String(entry?.id || '') === targetShotId)
    const variants = flattenYoloPlanVariants(yoloActivePlan)
      .filter((variant) => variant.sceneId === targetSceneId && variant.shotId === targetShotId)
    if (!scene || !shot || variants.length === 0) {
      throw new Error(`No Music Video keyframe variants found for ${targetSceneId} ${targetShotId}.`)
    }

    const selectedWorkflowId = String(yoloStoryboardWorkflowId || '').trim()
    const selectedWorkflowLabel = getWorkflowDisplayLabel(selectedWorkflowId) || selectedWorkflowId
    const imageAssetById = new Map(
      (assets || [])
        .filter((asset) => asset?.type === 'image')
        .map((asset) => [asset.id, asset])
    )
    const findExistingImageAssetId = (ids = []) => {
      for (const assetId of ids) {
        if (assetId && imageAssetById.has(assetId)) return assetId
      }
      return null
    }
    const defaultPerformerReferenceId = findExistingImageAssetId([
      ...yoloMusicResolvedCast.map((entry) => entry?.assetId),
      yoloMusicArtistAsset?.id,
    ])
    const customWorkflowNeedsInput = selectedWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
      && Boolean(yoloMusicCustomKeyframeValidation?.endpoints?.inputImage)
    const selectedWorkflowNeedsInput = selectedWorkflowId === 'image-edit' || customWorkflowNeedsInput
    const summarizeAsset = (asset) => asset ? {
      id: asset.id,
      name: asset.name || '',
      absolutePath: asset.absolutePath || '',
      createdAt: asset.createdAt || null,
      width: Number(asset.width ?? asset.settings?.width) || null,
      height: Number(asset.height ?? asset.settings?.height) || null,
      prompt: String(asset.prompt || asset.settings?.prompt || ''),
      workflowId: String(asset?.yolo?.storyboardWorkflowId || asset.workflowId || asset.settings?.workflowId || ''),
      requestedWorkflowId: String(asset?.yolo?.requestedStoryboardWorkflowId || ''),
      fallbackReason: String(asset?.yolo?.storyboardFallbackReason || ''),
    } : null

    const variantReports = variants.map((variant) => {
      const rawShotType = String(variant?.musicShotType || variant?.shotType || '').trim()
      const resolvedShotType = resolveMusicVideoShotTypeFromText(rawShotType)
      let shotTypeOption = resolvedShotType ? getMusicVideoShotTypeOption(resolvedShotType) : null
      if (!shotTypeOption) {
        const coverageText = [variant?.coverage?.type, variant?.coverage?.label].filter(Boolean).join(' ')
        shotTypeOption = getMusicVideoShotTypeOption(
          /\b(?:b[_\s-]?roll|cutaway|environment|detail|insert)\b/i.test(coverageText)
            ? 'b_roll'
            : 'performance'
        )
      }
      const needsPerformerReference = Boolean(shotTypeOption?.needsVocalAlignment)
      const resolvedArtistAssetIds = Array.isArray(variant?.resolvedArtistAssetIds)
        ? variant.resolvedArtistAssetIds.filter(Boolean)
        : []
      const primaryReferenceAssetId = findExistingImageAssetId([
        ...resolvedArtistAssetIds,
        ...(needsPerformerReference ? [defaultPerformerReferenceId] : []),
      ])
      const missingRequiredReference = selectedWorkflowNeedsInput && !primaryReferenceAssetId
      const usesPromptOnlyFallback = missingRequiredReference && !needsPerformerReference
      const selectedWorkflowMakesItItself = selectedWorkflowId === FLUX2_KLEIN_WORKFLOW_ID
        || (selectedWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID && yoloMusicCustomRunsWithoutPicture)
      const expectedWorkflowId = usesPromptOnlyFallback && !selectedWorkflowMakesItItself ? 'z-image-turbo' : selectedWorkflowId
      const blockedReason = missingRequiredReference && needsPerformerReference
        ? `${selectedWorkflowLabel} needs a cast/reference image for this performance shot.`
        : ''
      const activeJobs = (generationQueue || [])
        .filter((job) => (
          job?.yolo?.stage === 'storyboard'
          && job?.yolo?.key === variant.key
          && NON_TERMINAL_JOB_STATUSES.includes(job.status)
        ))
        .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
      const latestAsset = yoloStoryboardAssetMap.get(variant.key) || null
      const assetHistory = (assets || [])
        .filter((asset) => (
          asset?.type === 'image'
          && asset?.yolo?.stage === 'storyboard'
          && asset?.yolo?.key === variant.key
        ))
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
        .slice(0, 10)
        .map(summarizeAsset)

      return {
        key: variant.key,
        angle: variant.angle || '',
        take: variant.take || 1,
        shotType: shotTypeOption?.id || rawShotType || '',
        selectedWorkflowId,
        selectedWorkflowLabel,
        expectedWorkflowId,
        expectedWorkflowLabel: getWorkflowDisplayLabel(expectedWorkflowId) || expectedWorkflowId,
        routingReason: usesPromptOnlyFallback ? 'reference-free-broll' : '',
        referenceAssetId: primaryReferenceAssetId,
        prompt: usesPromptOnlyFallback
          ? buildPromptOnlyBrollFallbackPrompt(variant)
          : String(variant.storyboardPrompt || variant.prompt || ''),
        blockedReason,
        activeJob: activeJobs[0] ? {
          id: activeJobs[0].id,
          status: activeJobs[0].status,
          progress: Number(activeJobs[0].progress) || 0,
          workflowId: activeJobs[0].workflowId || '',
          workflowLabel: activeJobs[0].workflowLabel || '',
          error: activeJobs[0].error || '',
        } : null,
        latestAsset: summarizeAsset(latestAsset),
        assetHistory,
      }
    })

    const blockedReasons = []
    if (!isConnected) blockedReasons.push('ComfyUI is not connected.')
    if (yoloActivePlanIsStale) blockedReasons.push('The director script changed. Press Use the changes in the Director Script step before remaking keyframes.')
    if (!selectedWorkflowId) blockedReasons.push('No Step 4 keyframe workflow is selected.')
    if (
      selectedWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
      && !yoloMusicCustomKeyframeValidation?.ok
    ) {
      blockedReasons.push(
        yoloMusicCustomKeyframeValidation?.message
          || 'The selected custom keyframe workflow is not ready.'
      )
    }
    for (const variant of variantReports) {
      if (variant.blockedReason) blockedReasons.push(variant.blockedReason)
      if (variant.activeJob) blockedReasons.push(`${variant.key} is already ${variant.activeJob.status}.`)
    }

    return {
      sceneId: targetSceneId,
      shotId: targetShotId,
      sceneLabel: scene.label || '',
      shotLabel: shot.scriptShotLabel || shot.label || '',
      imagePrompt: String(shot.imageBeat || shot.beat || shot.referenceImagePrompt || ''),
      selectedWorkflowId,
      selectedWorkflowLabel,
      resolution: {
        width: Number(effectiveImageResolution?.width) || null,
        height: Number(effectiveImageResolution?.height) || null,
      },
      videoFps: Number(yoloVideoFps) || null,
      connected: Boolean(isConnected),
      planIsStale: Boolean(yoloActivePlanIsStale),
      variantCount: variantReports.length,
      canRegenerate: blockedReasons.length === 0,
      blockedReasons: Array.from(new Set(blockedReasons)),
      variants: variantReports,
    }
  }, [
    assets,
    yoloMusicCustomRunsWithoutPicture,
    effectiveImageResolution,
    generationQueue,
    isConnected,
    isYoloMusicMode,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloMusicArtistAsset,
    yoloMusicCustomKeyframeValidation,
    yoloMusicResolvedCast,
    yoloMusicResolvedPlaces,
    yoloStoryboardAssetMap,
    yoloStoryboardWorkflowId,
    yoloVideoFps,
  ])

  useEffect(() => {
    const eventName = 'comfystudio-mcp-music-video-keyframe'
    const probeEventName = 'comfystudio-mcp-music-video-keyframe-probe'
    const handleProbe = (event) => {
      event?.detail?.respond?.({ ready: true })
    }
    const handler = async (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : () => {}
      try {
        const report = buildMcpMusicVideoKeyframeReport(detail.sceneId, detail.shotId)
        const operation = String(detail.operation || 'inspect').trim().toLowerCase()
        const previewOnly = operation !== 'regenerate' || detail.previewOnly !== false
        if (previewOnly) {
          respond({
            success: true,
            previewOnly: operation === 'regenerate',
            operation,
            report,
            message: operation === 'regenerate'
              ? `Previewed the Step 4 keyframe regeneration for ${report.sceneId} ${report.shotId}. Nothing was queued.`
              : `Inspected the Step 4 keyframe for ${report.sceneId} ${report.shotId}.`,
          })
          return
        }
        if (!report.canRegenerate) {
          respond({
            success: false,
            error: report.blockedReasons.join(' ') || 'This keyframe cannot be regenerated right now.',
            report,
          })
          return
        }
        const queuedCount = await handleQueueYoloShotStoryboard(report.sceneId, report.shotId, {
          skipMixedWorkflowConfirm: true,
        })
        if (!Number.isFinite(Number(queuedCount)) || Number(queuedCount) <= 0) {
          respond({
            success: false,
            error: 'Velorn did not queue a keyframe job. Inspect the shot again for its current state.',
            report,
          })
          return
        }
        respond({
          success: true,
          previewOnly: false,
          operation,
          queuedCount: Number(queuedCount),
          report,
          message: `Queued ${queuedCount} Step 4 keyframe regeneration job${Number(queuedCount) === 1 ? '' : 's'} for ${report.sceneId} ${report.shotId}.`,
        })
      } catch (error) {
        respond({
          success: false,
          error: error instanceof Error ? error.message : String(error || 'Could not process the Music Video keyframe request.'),
        })
      }
    }
    window.addEventListener(eventName, handler)
    window.addEventListener(probeEventName, handleProbe)
    return () => {
      window.removeEventListener(eventName, handler)
      window.removeEventListener(probeEventName, handleProbe)
    }
  }, [buildMcpMusicVideoKeyframeReport, handleQueueYoloShotStoryboard])

  const handleQueueYoloShotStoryboards = useCallback(async (targets = [], options = {}) => {
    const {
      resolutionOverride = null,
      productAssetIdOverride = undefined,
      modelAssetIdOverride = undefined,
      storyboardWorkflowIdOverride = '',
      storyboardReferenceAssetIdsOverride = [],
    } = options || {}
    const effectiveStoryboardWorkflowId = String(storyboardWorkflowIdOverride || yoloStoryboardWorkflowId || '').trim()
    const effectiveStoryboardSupportsReferenceAnchors = STORYBOARD_REFERENCE_WORKFLOW_IDS.has(effectiveStoryboardWorkflowId)
    const effectiveProductAsset = productAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === productAssetIdOverride) || null)
      : yoloAdProductAsset
    const effectiveModelAsset = modelAssetIdOverride !== undefined
      ? (assets.find((asset) => asset?.id === modelAssetIdOverride) || null)
      : yoloAdModelAsset
    const targetKeys = new Set(
      (Array.isArray(targets) ? targets : [])
        .map((target) => `${target?.sceneId || ''}|${target?.shotId || ''}`)
        .filter((key) => key !== '|')
    )
    if (targetKeys.size === 0) {
      setFormError('Select at least one shot before re-rendering keyframes.')
      return 0
    }
    if (!isConnected) return 0
    if (yoloActivePlanIsStale) {
      setFormError(isYoloMusicMode
        ? 'The director script changed. Press Use the changes in the Director Script step before remaking keyframes.'
        : 'Director plan is out of date. Click Build Plan again before re-rendering keyframes.')
      setDirectorSubTab('plan-script')
      return 0
    }
    if (
      !isYoloMusicMode &&
      yoloAdHasReferenceAnchors &&
      !effectiveStoryboardSupportsReferenceAnchors
    ) {
      setFormError(`Product/model references are not supported by ${getWorkflowDisplayLabel(effectiveStoryboardWorkflowId)} keyframes.`)
      return 0
    }
    if (
      !isYoloMusicMode &&
      ['image-edit-model-product', 'seedream-5-lite-image-edit'].includes(effectiveStoryboardWorkflowId) &&
      !effectiveModelAsset &&
      !effectiveProductAsset
    ) {
      setFormError('Selected keyframe workflow needs at least a model or product reference image.')
      return 0
    }
    const usesCustomMusicKeyframes = isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
    const usesCustomAdKeyframes = !isYoloMusicMode && effectiveStoryboardWorkflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID
    const usesCustomKeyframes = usesCustomMusicKeyframes || usesCustomAdKeyframes
    const customKeyframeValidation = usesCustomAdKeyframes ? yoloAdCustomKeyframeValidation : yoloMusicCustomKeyframeValidation
    if (usesCustomKeyframes && !customKeyframeValidation.ok) {
      setFormError(customKeyframeValidation.message || 'Load and validate a custom keyframe workflow before queueing.')
      return 0
    }
    if (!usesCustomKeyframes) {
      const depsOk = await validateDependenciesForQueue(
        [effectiveStoryboardWorkflowId],
        `keyframe re-render for ${targetKeys.size} selected shots`
      )
      if (!depsOk) return 0
    }

    const planToUse = yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan()
    if (!planToUse) return 0

    const variants = flattenYoloPlanVariants(planToUse)
      .filter((variant) => targetKeys.has(`${variant.sceneId || ''}|${variant.shotId || ''}`))
    if (variants.length === 0) {
      setFormError('No keyframe variants found for the selected shots.')
      return 0
    }

    return await queueYoloStoryboardVariants(variants, {
      allowExistingDoneKeys: true,
      skipConfirm: true,
      sourceLabel: `Queued keyframe re-render for ${targetKeys.size} selected shots`,
      resolutionOverride,
      productAssetIdOverride,
      modelAssetIdOverride,
      storyboardWorkflowIdOverride: effectiveStoryboardWorkflowId,
      storyboardReferenceAssetIdsOverride,
    })
  }, [
    assets,
    buildActiveYoloPlan,
    isConnected,
    isYoloMusicMode,
    queueYoloStoryboardVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloAdCustomKeyframeValidation,
    yoloMusicCustomKeyframeValidation,
    yoloActivePlan,
    yoloAdHasReferenceAnchors,
    yoloAdModelAsset,
    yoloAdProductAsset,
    yoloStoryboardSupportsReferenceAnchors,
    yoloStoryboardWorkflowId,
  ])

  const queueYoloVideoVariants = useCallback(async (variants, options = {}) => {
    const {
      allowExistingDoneKeys = false,
      skipConfirm = false,
      workflowId = yoloDefaultVideoWorkflowId,
      suppressEmptyError = false,
      sourceLabel = `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel.toLowerCase()} video pass`,
      resolutionOverride = null,
      videoReferenceAssetIds = [],
    } = options
    const normalizedVideoReferenceAssetIds = Array.from(new Set(
      (Array.isArray(videoReferenceAssetIds) ? videoReferenceAssetIds : [])
        .map((assetId) => String(assetId || '').trim())
        .filter(Boolean)
    ))

    if (!Array.isArray(variants) || variants.length === 0) {
      if (!suppressEmptyError) setFormError('No queueable shots. Build a plan first.')
      return 0
    }

    const adVariantNeedsLipSync = (variant) => {
      if (isYoloMusicMode) return false
      if (isUgcAdCreator || isBusinessAdCreator) return false
      if (!yoloAdVoiceoverAssetId) return false
      const talent = String(variant?.talentMode || '').toLowerCase()
      const hasTalkingTalent = talent.includes('spokesperson') || talent.includes('testimonial')
      return hasTalkingTalent && Boolean(String(variant?.dialogue || '').trim()) && !isSilentUgcDialogue(variant?.dialogue)
    }
    // UGC voiceover: when the user generated a consistent voice clip for this
    // shot (yoloUgcVoiceAssetMap, keyed by variant.key) and is rendering with
    // local LTX 2.3, route to the LTX 2.3 ID-LoRA lip-sync graph so the clip
    // drives the mouth (real lip-sync via the talkvid ID LoRA) and the voice
    // stays identical across shots — instead of LTX I2V inventing a fresh voice
    // per shot. (Plain ltx23-ia2v carries the audio but does NOT articulate the
    // mouth, so it is not used here.) Silent shots keep plain I2V.
    const ugcVoiceAssetForVariant = (variant) => {
      if (!isUgcAdCreator || isYoloMusicMode) return null
      if (isSilentUgcDialogue(variant?.dialogue)) return null
      return yoloUgcVoiceAssetMap.get(variant?.key) || null
    }
    const resolveVariantWorkflowId = (variant) => {
      if (adVariantNeedsLipSync(variant)) return MUSIC_VIDEO_SHOT_WORKFLOW_ID
      if (workflowId === 'ltx23-i2v' && ugcVoiceAssetForVariant(variant)) return 'ltx23-id-lora'
      return workflowId
    }
    const buildVideoVariantKey = (variantKey, variantWorkflowId = workflowId) => `${String(variantKey || '')}::${variantWorkflowId}`
    const existingKeys = getExistingYoloStageKeys('video')
    const activeVideoKeys = new Set(
      generationQueue
        .filter((job) => (
          job?.yolo?.stage === 'video' &&
          NON_TERMINAL_JOB_STATUSES.includes(job.status) &&
          job?.yolo?.key
        ))
        .map((job) => job.yolo.key)
    )
    const variantsToQueue = variants.filter((variant) => {
      if (!variant?.key) return false
      const variantScopedKey = buildVideoVariantKey(variant.key, resolveVariantWorkflowId(variant))
      if (activeVideoKeys.has(variantScopedKey) || activeVideoKeys.has(variant.key)) return false
      if (!allowExistingDoneKeys && (existingKeys.has(variantScopedKey) || existingKeys.has(variant.key))) return false
      return true
    })

    // Build a lookup from variant.key back to the source shot so we can pull
    // music-video-specific fields (musicShotType, audioStart, shotPrompt, etc.)
    // without coupling flattenYoloPlanVariants to music-video concepts.
    const musicShotByKey = new Map()
    if (isYoloMusicMode) {
      for (const scene of yoloActivePlan || []) {
        for (const shot of scene?.shots || []) {
          // variant keys have the form `${sceneId}|${shotId}|${angle}|T${take}`.
          // Music-video shots always flatten to one variant: angle='Medium shot', take=1.
          const angle = Array.isArray(shot?.angles) && shot.angles.length > 0 ? shot.angles[0] : 'Medium shot'
          const key = `${scene.id}|${shot.id}|${angle}|T1`
          musicShotByKey.set(key, shot)
        }
      }
    }

    const jobs = []
    let missing = 0
    let seedOffset = 0
    const videoResolution = {
      width: Number(resolutionOverride?.width) || resolution.width,
      height: Number(resolutionOverride?.height) || resolution.height,
    }
    for (const variant of variantsToQueue) {
      const storyboardAsset = yoloStoryboardAssetMap.get(variant.key)
      if (!storyboardAsset) {
        missing += 1
        continue
      }
      seedOffset += 1
      const effectiveWorkflowId = resolveVariantWorkflowId(variant)
      const videoDurationOptions = getVideoDurationPresets(effectiveWorkflowId)
      const videoDuration = videoDurationOptions.reduce((closest, candidate) => (
        Math.abs(candidate - variant.durationSeconds) < Math.abs(closest - variant.durationSeconds) ? candidate : closest
      ), videoDurationOptions[0])
      const usesCustomMusicVideoWorkflow = isYoloMusicMode && effectiveWorkflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
      const customVideoWorkflowName = yoloMusicCustomVideoWorkflow?.name || 'Custom Workflow'
      const isAdLipSyncShot = !isYoloMusicMode && effectiveWorkflowId === MUSIC_VIDEO_SHOT_WORKFLOW_ID
      const variantScopedKey = buildVideoVariantKey(variant.key, effectiveWorkflowId)
      const isSeedanceUgcVideo = !isYoloMusicMode && effectiveWorkflowId === SEEDANCE_UGC_VIDEO_WORKFLOW_ID
      // Experimental: feed the consistent UGC voice clip into Seedance as a
      // reference audio (with its own audio generation OFF) to test whether
      // Seedance lip-syncs to a provided track. If it does, we get consistent
      // voice + lip-sync in one model; if it only borrows the voice character,
      // we fall back to a dedicated lip-sync pass. LTX 2.3 conditions on audio
      // but does not articulate the mouth, so it is not a lip-sync path.
      const seedanceVoiceAsset = isSeedanceUgcVideo ? ugcVoiceAssetForVariant(variant) : null
      const videoAssetFieldIds = isSeedanceUgcVideo
        ? (() => {
          const acc = normalizedVideoReferenceAssetIds
            .filter((assetId) => assetId !== storyboardAsset.id)
            .slice(0, 3)
            .reduce((map, assetId, index) => {
              map[`referenceImage${index + 2}`] = assetId
              return map
            }, {})
          if (seedanceVoiceAsset) acc.referenceAudio1 = seedanceVoiceAsset.id
          return acc
        })()
        : {}
      // Same set as yoloSelectedVideoWorkflowSupportsCustomFps — only
      // workflows whose modify*Workflow helper accepts an fps input
      // get the user's YOLO FPS setting; cloud providers ignore it.
      const customFpsWorkflowIds = new Set(['wan22-i2v', 'ltx23-i2v', 'ltx23-ia2v', 'ltx23-id-lora', MUSIC_VIDEO_SHOT_WORKFLOW_ID, CUSTOM_MUSIC_VIDEO_WORKFLOW_ID])
      const requestedFps = customFpsWorkflowIds.has(String(effectiveWorkflowId || '').trim())
        ? (Number(yoloVideoFps) || 24)
        : null

      // Music-video-specific payload threaded into the job, consumed by the
      // music-video case in runJob's switch.
      const musicShot = isYoloMusicMode ? musicShotByKey.get(variant.key) : null
      const musicShotPayload = musicShot ? normalizeMusicVideoShot({
        shotType: musicShot.musicShotType,
        audioStart: musicShot.audioStart,
        length: musicShot.length || musicShot.durationSeconds,
        shotPrompt: musicShot.shotPrompt || musicShot.videoBeat || musicShot.beat,
        referenceImagePrompt: musicShot.referenceImagePrompt,
      }) : isAdLipSyncShot ? normalizeMusicVideoShot({
        shotType: 'performance',
        audioStart: 0,
        length: variant.durationSeconds || videoDuration,
        shotPrompt: [
          buildAdVideoPromptWithNoTextGuard(variant.videoPrompt || variant.prompt, {
            omitTerms: [yoloAdBrandName, yoloAdProductName],
          }),
          variant.dialogue ? `The spokesperson lip-syncs this dialogue naturally: "${variant.dialogue}".` : '',
          'Believable commercial facial performance, natural mouth sync, direct-to-camera delivery when appropriate.',
        ].filter(Boolean).join(' '),
        referenceImagePrompt: variant.storyboardPrompt || variant.prompt,
      }) : null

      const adVideoPromptSource = !isYoloMusicMode
        ? removeUgcDialogueFragments(variant.videoPrompt || variant.prompt)
        : ''
      // UGC + LTX 2.3 ONLY. LTX 2.3 is audio-native and speaks sentence-like text
      // from its prompt, so the marketing copy in the shared scene context (audience
      // descriptor, Hook, Core reason to care, Proof moment, CTA, Destination) gets
      // read aloud after the real line. Strip those fields for this path only so the
      // creator speaks just the shot's dialogue. The gate excludes Seedance
      // (SEEDANCE_UGC_VIDEO_WORKFLOW_ID), WAN 2.2 (wan22-i2v), the music-video
      // creator (isYoloMusicMode / MUSIC_VIDEO_SHOT_WORKFLOW_ID), short film
      // (separate handleQueueShortFilmVideos path), and the Business creator
      // (isUgcAdCreator). See removeUgcSceneBriefFragments for the rationale.
      const isUgcLtxAdVideo = isUgcAdCreator && !isYoloMusicMode && (effectiveWorkflowId === 'ltx23-i2v' || effectiveWorkflowId === 'ltx23-ia2v' || effectiveWorkflowId === 'ltx23-id-lora')
      // When this UGC shot resolved to an LTX audio-driven graph, attach the
      // matching voice clip so runJob uploads it and feeds it in as the audio.
      const ugcVoiceAsset = (effectiveWorkflowId === 'ltx23-ia2v' || effectiveWorkflowId === 'ltx23-id-lora') ? ugcVoiceAssetForVariant(variant) : null
      const adVideoPromptCleanSource = isUgcLtxAdVideo
        ? removeUgcSceneBriefFragments(adVideoPromptSource)
        : adVideoPromptSource
      const adVideoPrompt = !isYoloMusicMode
        ? buildAdVideoPromptWithNoTextGuard(adVideoPromptCleanSource, {
          omitTerms: [yoloAdBrandName, yoloAdProductName],
        })
        : null
      const seedanceUgcDialogue = isSeedanceUgcVideo ? extractUgcDialogueFromVariant(variant) : ''
      const seedanceUgcVisualPrompt = isSeedanceUgcVideo
        ? buildAdVideoPromptWithNoTextGuard([
          removeUgcDialogueFragments(variant.videoPrompt || variant.prompt),
          variant.productAction ? `Product action: ${variant.productAction}.` : '',
        ].filter(Boolean).join(' '), {
          omitTerms: [yoloAdBrandName, yoloAdProductName],
        })
        : null
      const seedanceUgcPrompt = isSeedanceUgcVideo
        ? [
          `Create only this UGC video shot: ${variant.sceneId || 'Scene'} ${variant.shotId || 'Shot'}.`,
          'Use the provided keyframe and references for identity, product, and environment continuity.',
          'Do not include dialogue, actions, or cuts from any other shot.',
          seedanceUgcVisualPrompt,
          seedanceUgcDialogue
            ? `Spoken dialogue exactly: "${seedanceUgcDialogue}". Do not say any other words.`
            : 'No spoken dialogue. Keep the creator natural without talking.',
          'Keep it authentic, handheld phone-shot UGC. Do not add captions, subtitles, UI text, or on-screen words.',
        ].filter(Boolean).join(' ')
        : null
      jobs.push(createQueuedJob({
        category: 'video',
        workflowId: effectiveWorkflowId,
        workflowLabel: usesCustomMusicVideoWorkflow
          ? `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel} Video (${customVideoWorkflowName})`
          : `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel} Video (${getWorkflowDisplayLabel(effectiveWorkflowId)})`,
        needsImage: true,
        inputAssetId: storyboardAsset.id,
        inputAssetName: storyboardAsset.name || variant.key,
        inputFromTimelineFrame: false,
        prompt: musicShotPayload?.shotPrompt || seedanceUgcPrompt || adVideoPrompt || variant.videoPrompt || variant.prompt,
        negativePrompt: !isYoloMusicMode
          ? buildAdVideoNegativePrompt(negativePrompt)
          : buildMusicVideoNegativePrompt(negativePrompt, musicShotPayload?.shotType),
        duration: musicShotPayload?.length || videoDuration,
        fps: requestedFps,
        seed: Number(seed) + seedOffset,
        resolution: videoResolution,
        referenceAssetId1: null,
        referenceAssetId2: null,
        ...(Object.keys(videoAssetFieldIds).length > 0 ? { assetFieldIds: videoAssetFieldIds } : {}),
        ...(isSeedanceUgcVideo ? { generateAudio: !seedanceVoiceAsset } : {}),
        ...(ugcVoiceAsset ? { audioAssetId: ugcVoiceAsset.id } : {}),
        directorLabel: yoloQueueNameLabel,
        // Carry the song audio asset id + mode-specific audio metadata so runJob
        // can upload it once per job and pass the uploaded filename into the
        // music-video workflow modifier.
        musicAudioAssetId: isYoloMusicMode ? yoloMusicAudioAssetId : (isAdLipSyncShot ? yoloAdVoiceoverAssetId : null),
        musicAudioKind: isYoloMusicMode ? yoloMusicAudioKind : (isAdLipSyncShot ? 'vocal_stem' : null),
        musicShot: musicShotPayload,
        ...(effectiveWorkflowId === MINIMAX_H3_LOCAL_WORKFLOW_ID ? { videoQuality: yoloMusicVideoQuality } : {}),
        ...(effectiveWorkflowId === MINIMAX_H3_CLOUD_WORKFLOW_ID && isYoloMusicMode ? { videoQuality: yoloMusicCloudVideoLevel } : {}),
        customWorkflow: usesCustomMusicVideoWorkflow
          ? {
            name: customVideoWorkflowName,
            jsonText: yoloMusicCustomVideoWorkflow?.jsonText || '',
          }
          : null,
        yolo: {
          mode: yoloModeKey,
          stage: 'video',
          key: variantScopedKey,
          variantKey: variant.key,
          workflowId: effectiveWorkflowId,
          sceneId: variant.sceneId,
          shotId: variant.shotId,
          angle: variant.angle,
          take: variant.take,
          durationSeconds: variant.durationSeconds,
          adBeat: !isYoloMusicMode ? (variant.adBeat || '') : '',
          productAction: !isYoloMusicMode ? (variant.productAction || '') : '',
          productMode: !isYoloMusicMode ? (variant.productMode || '') : '',
          talentMode: !isYoloMusicMode ? (variant.talentMode || '') : '',
          textOverlay: !isYoloMusicMode ? (variant.textOverlay || '') : '',
          endCard: !isYoloMusicMode ? (variant.endCard || '') : '',
          dialogue: !isYoloMusicMode ? (variant.dialogue || '') : '',
          profile: isYoloMusicMode ? yoloMusicQualityProfile : yoloNormalizedAdVideoTier,
          profileRuntime: !isYoloMusicMode ? (isAdLipSyncShot ? 'local' : yoloVideoProfileRuntime) : null,
          // Origin pass, mirrored from the keyframe stage so videos
          // inherit the same badge/filename token as their keyframe.
          pass: (isYoloMusicMode && variant?.pass && typeof variant.pass === 'object') ? variant.pass : null,
          coverage: (isYoloMusicMode && variant?.coverage && typeof variant.coverage === 'object') ? variant.coverage : null,
        },
      }))
    }

    if (jobs.length === 0) {
      if (!suppressEmptyError) {
        setFormError(
          variantsToQueue.length === 0
            ? (
              allowExistingDoneKeys
                ? 'Selected shot video is already queued/running. Wait for it to finish, then try again.'
                : 'All selected video variants are already in this queue/run.'
            )
            : 'No keyframe images found yet. Queue or re-render keyframes first, then queue video.'
        )
      }
      return 0
    }

    if (!skipConfirm) {
      const confirmed = await confirmLargeQueueBatch(jobs.length, 'video')
      if (!confirmed) {
        setFormError('Queue cancelled')
        return 0
      }
    }

    setGenerationQueue(prev => [...prev, ...jobs])
    setFormError(missing > 0 ? `Queued ${jobs.length} video jobs (${missing} variants still missing keyframe images)` : null)
    addComfyLog('status', `${sourceLabel} queued: ${jobs.length} job${jobs.length === 1 ? '' : 's'}${missing > 0 ? ` (${missing} missing)` : ''}`)
    return jobs.length
  }, [
    addComfyLog,
    confirmLargeQueueBatch,
    createQueuedJob,
    generationQueue,
    getExistingYoloStageKeys,
    isBusinessAdCreator,
    isUgcAdCreator,
    isYoloMusicMode,
    negativePrompt,
    seed,
    resolution.height,
    resolution.width,
    yoloActivePlan,
    yoloAdBrandName,
    yoloAdProductName,
    yoloAdVoiceoverAssetId,
    yoloDefaultVideoWorkflowId,
    yoloMusicAudioAssetId,
    yoloMusicVideoQuality,
    yoloMusicCloudVideoLevel,
    yoloMusicAudioKind,
    yoloMusicCustomVideoWorkflow,
    yoloMusicQualityProfile,
    yoloNormalizedAdVideoTier,
    yoloVideoProfileRuntime,
    yoloVideoFps,
    yoloModeKey,
    yoloModeLabel,
    yoloQueueNameLabel,
    yoloStoryboardAssetMap,
    yoloUgcVoiceAssetMap,
  ])

  const handleQueueUgcVoices = useCallback(async (options = {}) => {
    const {
      voice = 'Jessica (female, american)',
      stability = 0.5,
      similarityBoost = 0.75,
      style = 0,
      speed = 1,
      model = 'eleven_v3',
      planOverride = null,
      force = false,
      // Per-variant final spoken text (already includes any [emotion] tag the
      // UI injected). Falls back to the variant's dialogue when absent.
      lineOverrides = {},
      // When set, only (re)generate these variant keys — used for per-line retakes.
      onlyVariantKeys = null,
    } = options || {}

    if (!isConnected) {
      setFormError('ComfyUI is not connected yet. Start ComfyUI, then generate voices.')
      return { queued: 0, skipped: 0 }
    }

    const planToUse = Array.isArray(planOverride) && planOverride.length > 0
      ? planOverride
      : (yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan())
    if (!planToUse) return { queued: 0, skipped: 0 }

    const onlyKeys = Array.isArray(onlyVariantKeys) && onlyVariantKeys.length > 0
      ? new Set(onlyVariantKeys.map((key) => String(key)))
      : null
    const lineTextFor = (variant) => {
      const override = String(lineOverrides?.[variant.key] || '').trim()
      return override || extractUgcDialogueFromVariant(variant)
    }
    const voicedVariants = flattenYoloPlanVariants(planToUse).filter((variant) => {
      if (!variant?.key) return false
      if (onlyKeys && !onlyKeys.has(String(variant.key))) return false
      if (isSilentUgcDialogue(variant?.dialogue)) return false
      return Boolean(lineTextFor(variant))
    })
    if (voicedVariants.length === 0) {
      setFormError('No spoken lines found. Add Creator lines in Script Review, then generate voices.')
      return { queued: 0, skipped: 0 }
    }

    const depsOk = await validateDependenciesForQueue([ELEVENLABS_TTS_WORKFLOW_ID], 'UGC voiceover')
    if (!depsOk) return { queued: 0, skipped: 0 }

    const activeVoiceKeys = new Set(
      generationQueue
        .filter((job) => (
          job?.workflowId === ELEVENLABS_TTS_WORKFLOW_ID &&
          NON_TERMINAL_JOB_STATUSES.includes(job.status) &&
          job?.yolo?.stage === 'voice' &&
          job?.yolo?.variantKey
        ))
        .map((job) => String(job.yolo.variantKey))
    )

    let skipped = 0
    const jobs = []
    voicedVariants.forEach((variant, index) => {
      if (!force && activeVoiceKeys.has(String(variant.key))) {
        skipped += 1
        return
      }
      const line = lineTextFor(variant)
      // A retake (force) wants a genuinely different read, so vary the seed;
      // a fresh batch stays deterministic per line.
      const lineSeed = force
        ? Number(seed) + index + 1 + Math.floor(Math.random() * 1000000)
        : Number(seed) + index + 1
      jobs.push(createQueuedJob({
        category: 'audio',
        workflowId: ELEVENLABS_TTS_WORKFLOW_ID,
        workflowLabel: 'UGC Voiceover (ElevenLabs)',
        needsImage: false,
        inputAssetType: null,
        inputAssetId: null,
        inputAssetName: '',
        prompt: line,
        musicTags: line,
        duration: null,
        fps: null,
        resolution: null,
        seed: lineSeed,
        directorLabel: yoloQueueNameLabel,
        elevenLabsTts: {
          text: line,
          voice,
          stability,
          model,
          speed,
          similarityBoost,
          useSpeakerBoost: false,
          style,
          languageCode: '',
          outputFormat: 'mp3_44100_192',
        },
        yolo: {
          mode: yoloModeKey,
          stage: 'voice',
          key: variant.key,
          variantKey: variant.key,
          workflowId: ELEVENLABS_TTS_WORKFLOW_ID,
          sceneId: variant.sceneId,
          shotId: variant.shotId,
          angle: variant.angle,
          take: variant.take,
          dialogue: line,
        },
      }))
    })

    if (jobs.length === 0) {
      setFormError(skipped > 0 ? 'Those voice lines are already generating.' : 'No voice jobs were queued.')
      return { queued: 0, skipped }
    }

    setGenerationQueue((prev) => [...prev, ...jobs])
    setFormError(null)
    addComfyLog('status', `UGC voiceover queued: ${jobs.length} line${jobs.length === 1 ? '' : 's'}${skipped > 0 ? ` (${skipped} already active)` : ''}`)
    return { queued: jobs.length, skipped }
  }, [
    addComfyLog,
    buildActiveYoloPlan,
    createQueuedJob,
    generationQueue,
    isConnected,
    seed,
    validateDependenciesForQueue,
    yoloActivePlan,
    yoloModeKey,
    yoloQueueNameLabel,
  ])

  // One-time generation of voice audition clips. Each clip is a short fixed
  // identity line on the stable v2 model; results are cached globally by
  // saveGenerationResult (stage 'voice-preview') so this only ever runs once
  // per voice across all projects.
  const handleQueueUgcVoicePreviews = useCallback(async (voices = []) => {
    if (!isConnected) {
      setFormError('ComfyUI is not connected yet. Start ComfyUI, then generate voice previews.')
      return { queued: 0 }
    }
    const list = Array.from(new Set((Array.isArray(voices) ? voices : []).map((v) => String(v || '').trim()).filter(Boolean)))
    if (list.length === 0) return { queued: 0 }

    const depsOk = await validateDependenciesForQueue([ELEVENLABS_TTS_WORKFLOW_ID], 'voice previews')
    if (!depsOk) return { queued: 0 }

    const jobs = list.map((voice, index) => {
      const firstName = String(voice).split('(')[0].trim().split(/\s+/)[0] || 'this voice'
      const text = `Hi, this is ${firstName}. This is what I sound like.`
      return createQueuedJob({
        category: 'audio',
        workflowId: ELEVENLABS_TTS_WORKFLOW_ID,
        workflowLabel: 'Voice Preview (ElevenLabs)',
        needsImage: false,
        inputAssetType: null,
        inputAssetId: null,
        inputAssetName: '',
        prompt: text,
        musicTags: text,
        duration: null,
        fps: null,
        resolution: null,
        seed: Number(seed) + index + 1,
        elevenLabsTts: {
          text,
          voice,
          stability: 0.5,
          model: 'eleven_multilingual_v2',
          speed: 1,
          similarityBoost: 0.75,
          useSpeakerBoost: false,
          style: 0,
          languageCode: '',
          outputFormat: 'mp3_44100_192',
        },
        yolo: {
          mode: 'ad',
          stage: 'voice-preview',
          voicePreviewVoice: voice,
          workflowId: ELEVENLABS_TTS_WORKFLOW_ID,
        },
      })
    })

    setGenerationQueue((prev) => [...prev, ...jobs])
    setFormError(null)
    addComfyLog('status', `Voice previews queued: ${jobs.length}`)
    return { queued: jobs.length }
  }, [addComfyLog, createQueuedJob, isConnected, seed, validateDependenciesForQueue])

  // UGC one-shot: produce the whole ad from one prompt + references. Two engines:
  //  • Seedance 2.0 (cloud r2v) — multi-reference, native audio, true cuts.
  //  • LTX 2.3 (local) — no multi-reference input, so with references we first
  //    compose ONE reference-anchored first frame (gpt-image-2-ugc-keyframe) and
  //    then animate it with LTX i2v (a single evolving ~15s shot). With no
  //    references it falls back to prompt-only LTX t2v. Seedance/LTX cap ~15s.
  const handleQueueUgcOneShot = useCallback(async (options = {}) => {
    const {
      model = 'seedance',
      prompt = '',
      framePrompt = '',
      duration = 10,
      width = 720,
      height = 1280,
      referenceAssetIds = [],
    } = options || {}

    if (!isConnected) {
      setFormError('ComfyUI is not connected yet. Start ComfyUI, then generate.')
      return { queued: 0 }
    }
    const cleanPrompt = String(prompt || '').trim()
    if (!cleanPrompt) {
      setFormError('Write or generate the ad prompt before generating.')
      return { queued: 0 }
    }
    // Scrub brief metadata (CTA / destination URL / hook labels / "text overlay")
    // and append the no-text guard so the model doesn't burn captions or the URL
    // onto the video. Same cleanup the per-shot ad path uses.
    const guardedPrompt = buildAdVideoPromptWithNoTextGuard(removeUgcSceneBriefFragments(cleanPrompt))
    const videoNegativePrompt = buildAdVideoNegativePrompt(negativePrompt)

    const refs = Array.from(new Set(
      (Array.isArray(referenceAssetIds) ? referenceAssetIds : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    )).slice(0, 4)
    const dur = Math.max(1, Math.min(15, Math.round(Number(duration) || 10)))
    const resolution = { width: Number(width) || 720, height: Number(height) || 1280 }
    const isLtx = model === 'ltx'

    // LTX + references → compose a first frame LOCALLY (Qwen Image Edit 2509,
    // which combines a primary image + up to 2 reference images), then the
    // watcher effect animates it with LTX i2v. Keeps the whole LTX path local —
    // no paid cloud model. refs order is [creator, product, environment]:
    // creator is the primary image, product + environment become references.
    if (isLtx && refs.length > 0) {
      const depsOk = await validateDependenciesForQueue(['image-edit', 'ltx23-i2v'], 'UGC one-shot (LTX)')
      if (!depsOk) return { queued: 0 }
      const token = `oneshot_${Date.now()}`
      const composePrompt = [
        'Combine the provided images into one clean vertical 9:16 UGC selfie keyframe. The primary image is the creator; the reference images are the product and the environment.',
        'Keep the creator identity and wardrobe, keep the product shape and label believable, and use the environment for the room, lighting, surfaces, and colors. The creator holds the product near their face, talking to camera. Photoreal shot-on-iPhone look, no text overlays, no extra people, no duplicate products, no warped hands.',
        String(framePrompt || cleanPrompt),
      ].filter(Boolean).join('\n\n').slice(0, 1500)
      const frameJob = createQueuedJob({
        category: 'image',
        workflowId: 'image-edit',
        workflowLabel: 'UGC One-Shot First Frame (Qwen Image Edit, local)',
        needsImage: true,
        inputAssetType: 'image',
        inputAssetId: refs[0],
        inputAssetName: '',
        referenceAssetId1: refs[1] || null,
        referenceAssetId2: refs[2] || null,
        prompt: composePrompt,
        negativePrompt: buildAdVideoNegativePrompt(''),
        seed: Math.floor(Math.random() * 1000000000),
        resolution,
        directorLabel: 'UGC One-Shot Frame',
        yolo: { mode: 'ad', stage: 'oneshot-frame', oneShotToken: token, workflowId: 'image-edit' },
      })
      setGenerationQueue((prev) => [...prev, frameJob])
      // Send the prompt VERBATIM (no scrub) to match what works in ComfyUI; the
      // workflow's baked negative already suppresses text and is tuned for motion.
      setPendingLtxOneShots((prev) => [...prev, { token, prompt: cleanPrompt, duration: dur, width: resolution.width, height: resolution.height }])
      setFormError(null)
      addComfyLog('status', 'UGC one-shot: composing a first frame locally (Qwen), then LTX 2.3 animates it')
      return { queued: 1, chained: true }
    }

    const workflowId = isLtx ? 'ltx23-t2v' : SEEDANCE_UGC_VIDEO_WORKFLOW_ID
    const modelLabel = isLtx ? 'LTX 2.3' : 'Seedance 2.0'
    const depsOk = await validateDependenciesForQueue([workflowId], 'UGC one-shot')
    if (!depsOk) return { queued: 0 }

    // Seedance r2v takes the references directly; LTX t2v (no refs) is prompt-only.
    const assetFieldIds = {}
    if (!isLtx) refs.forEach((id, index) => { assetFieldIds[`referenceImage${index + 1}`] = id })

    const job = createQueuedJob({
      category: 'video',
      workflowId,
      workflowLabel: `UGC One-Shot (${modelLabel})`,
      needsImage: false,
      inputAssetType: null,
      inputAssetId: null,
      inputAssetName: '',
      // LTX: send the prompt verbatim + leave the baked (motion-tuned) negative.
      // Seedance: keep the scrubbed prompt + no-text negative.
      prompt: isLtx ? cleanPrompt : guardedPrompt,
      negativePrompt: isLtx ? '' : videoNegativePrompt,
      duration: dur,
      fps: isLtx ? 25 : null, // LTX 2.3 native rate (25fps) — keeps motion/audio aligned for lip-sync.
      resolution,
      seed: Math.floor(Math.random() * 1000000000),
      ...(isLtx ? {} : { generateAudio: true }),
      ...(Object.keys(assetFieldIds).length > 0 ? { assetFieldIds } : {}),
      directorLabel: 'UGC One-Shot',
      yolo: { mode: 'ad', stage: 'oneshot', workflowId },
    })

    setGenerationQueue((prev) => [...prev, job])
    setFormError(null)
    addComfyLog('status', `UGC one-shot queued (${modelLabel})`)
    return { queued: 1 }
  }, [addComfyLog, createQueuedJob, isConnected, seed, validateDependenciesForQueue, yoloVideoFps])

  // Watcher: when an LTX one-shot's composed first frame finishes, animate it.
  useEffect(() => {
    if (pendingLtxOneShots.length === 0) return
    const animations = []
    for (const pending of pendingLtxOneShots) {
      if (firedOneShotTokensRef.current.has(pending.token)) continue
      const frame = assets.find((a) => a?.type === 'image'
        && ((a?.yolo?.oneShotToken || a?.settings?.yolo?.oneShotToken) === pending.token))
      if (!frame) continue
      firedOneShotTokensRef.current.add(pending.token)
      animations.push(createQueuedJob({
        category: 'video',
        workflowId: 'ltx23-i2v',
        workflowLabel: 'UGC One-Shot (LTX 2.3)',
        needsImage: true,
        inputAssetType: 'image',
        inputAssetId: frame.id,
        inputAssetName: frame.name || '',
        prompt: pending.prompt,
        // Empty → modifier leaves the workflow's baked negative (tuned for motion
        // + teeth/face), which the lip-sync depends on. Don't clobber it.
        negativePrompt: '',
        duration: pending.duration,
        fps: 25, // LTX 2.3 is natively trained at 25fps — required for lip-sync to land.
        resolution: { width: pending.width, height: pending.height },
        seed: Math.floor(Math.random() * 1000000000),
        directorLabel: 'UGC One-Shot',
        yolo: { mode: 'ad', stage: 'oneshot', workflowId: 'ltx23-i2v' },
      }))
      addComfyLog('status', 'First frame ready — animating with LTX 2.3')
    }
    if (animations.length > 0) {
      setGenerationQueue((prev) => [...prev, ...animations])
      setPendingLtxOneShots((prev) => prev.filter((p) => !firedOneShotTokensRef.current.has(p.token)))
    }
  }, [assets, pendingLtxOneShots, createQueuedJob, negativePrompt, seed, yoloVideoFps, addComfyLog])

  const handleQueueYoloVideos = useCallback(async (options = {}) => {
    const {
      planOverride = null,
      skipStaleCheck = false,
      skipConfirm = false,
      sourceLabel = `${DIRECTOR_MODE_BETA_LABEL} ${yoloModeLabel.toLowerCase()} video pass`,
      allowExistingDoneKeys = false,
      targetWorkflowIds = null,
      resolutionOverride = null,
      videoReferenceAssetIds = [],
    } = options || {}
    if (!isConnected) {
      setFormError('ComfyUI is not connected yet. Start ComfyUI, then queue videos.')
      return 0
    }
    if (yoloActivePlanIsStale && !skipStaleCheck) {
      setFormError('Director plan is out of date. Click Build Plan again before queueing videos.')
      setDirectorSubTab('plan-script')
      return 0
    }
    const planToUse = Array.isArray(planOverride) && planOverride.length > 0
      ? planOverride
      : (yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan())
    if (!planToUse) return 0

    const variants = flattenYoloPlanVariants(planToUse)
    if (variants.length === 0) {
      setFormError('No queueable shots. Build a plan first.')
      return 0
    }

    const targets = Array.from(new Set(
      (Array.isArray(targetWorkflowIds) && targetWorkflowIds.length > 0
        ? targetWorkflowIds
        : yoloSelectedVideoWorkflowIds)
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    ))
    if (targets.length === 0) {
      setFormError('Choose a video workflow before queueing videos.')
      return 0
    }
    const usesCustomMusicVideoWorkflow = isYoloMusicMode && targets.includes(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (usesCustomMusicVideoWorkflow && !yoloMusicCustomVideoValidation.ok) {
      setFormError(yoloMusicCustomVideoValidation.message || 'Load and validate a custom video workflow before queueing.')
      return 0
    }
    const dependencyTargets = targets.filter((id) => id !== CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (dependencyTargets.length > 0) {
      const depsOk = await validateDependenciesForQueue(
        dependencyTargets,
        sourceLabel
      )
      if (!depsOk) return 0
    }

    if (targets.length > 1 && !skipConfirm) {
      const estimatedJobs = variants.length * targets.length
      const confirmed = await confirmLargeQueueBatch(estimatedJobs, 'video')
      if (!confirmed) {
        setFormError('Queue cancelled')
        return 0
      }
    }

    let totalQueued = 0
    for (const targetWorkflowId of targets) {
      totalQueued += await queueYoloVideoVariants(variants, {
        workflowId: targetWorkflowId,
        allowExistingDoneKeys,
        skipConfirm: skipConfirm || targets.length > 1,
        suppressEmptyError: targets.length > 1,
        resolutionOverride,
        videoReferenceAssetIds,
        sourceLabel: targets.length > 1
          ? `${sourceLabel} (${getWorkflowDisplayLabel(targetWorkflowId)})`
          : sourceLabel,
      })
    }
    if (totalQueued === 0) {
      setFormError('No video jobs were queued. If they already completed, use Queue Shot Video for targeted reruns.')
    }
    return totalQueued
  }, [
    buildActiveYoloPlan,
    confirmLargeQueueBatch,
    isConnected,
    isYoloMusicMode,
    queueYoloVideoVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloMusicCustomVideoValidation,
    yoloActivePlan,
    yoloSelectedVideoWorkflowIds,
    yoloModeLabel,
  ])

  const handleCreateStoryboardPdf = useCallback(async () => {
    if (creatingStoryboardPdf) return
    if (!currentProjectHandle) {
      setFormError('Open a project folder first so keyframe PDFs can be saved.')
      addComfyLog('error', 'Keyframe PDF export requires an open project folder.')
      return
    }

    const items = []
    const seenAssetIds = new Set()

    for (let index = 0; index < yoloQueueVariants.length; index += 1) {
      const variant = yoloQueueVariants[index]
      const asset = yoloStoryboardAssetMap.get(variant?.key)
      if (!asset?.url) continue
      if (asset?.id && seenAssetIds.has(asset.id)) continue
      if (asset?.id) seenAssetIds.add(asset.id)
      items.push({
        assetId: asset.id || variant?.key || `storyboard-${index + 1}`,
        url: asset.url,
        prompt: String(asset.prompt || variant?.storyboardPrompt || variant?.prompt || '').trim(),
        sequence: index + 1,
        itemIndex: index,
        sceneId: String(variant?.sceneId || asset?.yolo?.sceneId || ''),
        shotId: String(variant?.shotId || asset?.yolo?.shotId || ''),
        angle: String(variant?.angle || asset?.yolo?.angle || ''),
        take: Number(variant?.take ?? asset?.yolo?.take) || null,
      })
    }

    // If the active plan is empty, still allow exporting from any latest keyframe images.
    if (items.length === 0) {
      const extractNumericOrder = (value) => {
        const match = String(value || '').match(/\d+/)
        const parsed = match ? Number(match[0]) : Number.POSITIVE_INFINITY
        return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY
      }
      const fallbackAssets = Array.from(yoloStoryboardAssetMap.values()).sort((a, b) => {
        const sceneDiff = extractNumericOrder(a?.yolo?.sceneId) - extractNumericOrder(b?.yolo?.sceneId)
        if (sceneDiff !== 0) return sceneDiff
        const shotDiff = extractNumericOrder(a?.yolo?.shotId) - extractNumericOrder(b?.yolo?.shotId)
        if (shotDiff !== 0) return shotDiff
        const angleDiff = extractNumericOrder(a?.yolo?.angle) - extractNumericOrder(b?.yolo?.angle)
        if (angleDiff !== 0) return angleDiff
        const takeDiff = (Number(a?.yolo?.take) || 0) - (Number(b?.yolo?.take) || 0)
        if (takeDiff !== 0) return takeDiff
        return new Date(a?.createdAt || 0).getTime() - new Date(b?.createdAt || 0).getTime()
      })
      for (let index = 0; index < fallbackAssets.length; index += 1) {
        const asset = fallbackAssets[index]
        if (!asset?.url) continue
        if (asset?.id && seenAssetIds.has(asset.id)) continue
        if (asset?.id) seenAssetIds.add(asset.id)
        items.push({
          assetId: asset.id || `storyboard-fallback-${index + 1}`,
          url: asset.url,
          prompt: String(asset.prompt || '').trim(),
          sequence: index + 1,
          itemIndex: index,
          sceneId: String(asset?.yolo?.sceneId || ''),
          shotId: String(asset?.yolo?.shotId || ''),
          angle: String(asset?.yolo?.angle || ''),
          take: Number(asset?.yolo?.take) || null,
        })
      }
    }

    if (items.length === 0) {
      setFormError('No keyframe images found yet. Queue or re-render keyframes first, then create the PDF.')
      addComfyLog('error', 'Keyframe PDF export skipped: no keyframe images available.')
      return
    }

    setCreatingStoryboardPdf(true)
    setFormError(null)
    addComfyLog('status', `Creating keyframe PDF from ${items.length} frame${items.length === 1 ? '' : 's'}...`)
    try {
      const exported = await exportStoryboardPdfBatch({
        id: `manual_keyframe_${Date.now()}`,
        createdAt: Date.now(),
        modeKey: yoloModeKey,
        modeLabel: yoloModeLabel,
        directorLabel: yoloQueueNameLabel,
        items,
      })

      if (!exported) {
        throw new Error('Keyframe PDF export did not return a file.')
      }
      addComfyLog('ok', `Keyframe PDF saved: ${exported.fileName}`)
      openStoryboardPdfPreview(exported.url)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || 'Keyframe PDF export failed')
      setFormError(`Keyframe PDF export failed: ${message}`)
      addComfyLog('error', `Keyframe PDF export failed: ${message}`)
    } finally {
      setCreatingStoryboardPdf(false)
    }
  }, [
    addComfyLog,
    creatingStoryboardPdf,
    currentProjectHandle,
    exportStoryboardPdfBatch,
    openStoryboardPdfPreview,
    yoloModeKey,
    yoloModeLabel,
    yoloQueueNameLabel,
    yoloQueueVariants,
    yoloStoryboardAssetMap,
  ])

  const handleQueueYoloShotVideo = useCallback(async (sceneId, shotId, options = {}) => {
    const {
      planOverride = null,
      skipStaleCheck = false,
      targetWorkflowIds = null,
      resolutionOverride = null,
      videoReferenceAssetIds = [],
    } = options || {}
    if (!isConnected) return
    if (yoloActivePlanIsStale && !skipStaleCheck) {
      setFormError('Director plan is out of date. Click Build Plan again before creating shot video.')
      setDirectorSubTab('plan-script')
      return
    }
    const targets = Array.from(new Set(
      (Array.isArray(targetWorkflowIds) && targetWorkflowIds.length > 0
        ? targetWorkflowIds
        : yoloSelectedVideoWorkflowIds)
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    ))
    if (targets.length === 0) {
      setFormError('Choose a video workflow before creating shot video.')
      return
    }
    const usesCustomMusicVideoWorkflow = isYoloMusicMode && targets.includes(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (usesCustomMusicVideoWorkflow && !yoloMusicCustomVideoValidation.ok) {
      setFormError(yoloMusicCustomVideoValidation.message || 'Load and validate a custom video workflow before queueing.')
      return
    }
    const dependencyTargets = targets.filter((id) => id !== CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (dependencyTargets.length > 0) {
      const depsOk = await validateDependenciesForQueue(
        dependencyTargets,
        `video re-render for ${sceneId} ${shotId}`
      )
      if (!depsOk) return
    }

    const planToUse = Array.isArray(planOverride) && planOverride.length > 0
      ? planOverride
      : (yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan())
    if (!planToUse) return

    const variants = flattenYoloPlanVariants(planToUse)
      .filter((variant) => variant.sceneId === sceneId && variant.shotId === shotId)
    if (variants.length === 0) {
      setFormError(`No video variants found for ${sceneId} ${shotId}.`)
      return
    }

    let totalQueued = 0
    for (const targetWorkflowId of targets) {
      totalQueued += await queueYoloVideoVariants(variants, {
        workflowId: targetWorkflowId,
        allowExistingDoneKeys: true,
        skipConfirm: true,
        suppressEmptyError: targets.length > 1,
        resolutionOverride,
        videoReferenceAssetIds,
        sourceLabel: `Queued video re-render for ${sceneId} ${shotId} (${getWorkflowDisplayLabel(targetWorkflowId)})`,
      })
    }
    if (totalQueued === 0) {
      setFormError(`No video jobs queued for ${sceneId} ${shotId}. Check if target workflows are already running.`)
    }
    return totalQueued
  }, [
    buildActiveYoloPlan,
    isConnected,
    isYoloMusicMode,
    queueYoloVideoVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloActivePlan,
    yoloMusicCustomVideoValidation,
    yoloSelectedVideoWorkflowIds,
  ])

  const buildMcpMusicVideoPlanReport = useCallback(() => {
    if (!isYoloMusicMode) {
      throw new Error('Open the Music Video workflow in Director before inspecting its plan.')
    }
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      throw new Error('The Music Video workflow does not have a parsed director script yet.')
    }

    const variants = flattenYoloPlanVariants(yoloActivePlan)
    const variantByShot = new Map()
    for (const variant of variants) {
      const key = `${variant?.sceneId || ''}|${variant?.shotId || ''}`
      if (key !== '|' && !variantByShot.has(key)) variantByShot.set(key, variant)
    }
    const selectedVideoWorkflowId = String(yoloSelectedVideoWorkflowIds?.[0] || '').trim()
    const getLatestVideoAsset = (variantKey) => {
      const matches = (assets || [])
        .filter((asset) => (
          asset?.type === 'video'
          && asset?.yolo?.mode === 'music'
          && asset?.yolo?.stage === 'video'
          && (
            asset?.yolo?.variantKey === variantKey
            || asset?.yolo?.key === variantKey
            || asset?.yolo?.key === `${variantKey}::${selectedVideoWorkflowId}`
          )
          && (
            !selectedVideoWorkflowId
            || !asset?.yolo?.workflowId
            || asset?.yolo?.workflowId === selectedVideoWorkflowId
          )
        ))
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
      return matches[0] || null
    }
    let shotCount = 0
    let readyKeyframeCount = 0
    let readyVideoCount = 0
    let activeKeyframeCount = 0
    let activeVideoCount = 0

    const scenes = yoloActivePlan.map((scene, sceneIndex) => ({
      sceneId: String(scene?.id || `S${sceneIndex + 1}`),
      label: scene?.label || '',
      pass: scene?.pass || null,
      coverage: scene?.coverage || null,
      shots: (scene?.shots || []).map((shot, shotIndex) => {
        shotCount += 1
        const sceneId = String(scene?.id || `S${sceneIndex + 1}`)
        const shotId = String(shot?.id || `${sceneId}_SH${shotIndex + 1}`)
        const variant = variantByShot.get(`${sceneId}|${shotId}`) || null
        const keyframeAsset = variant?.key ? yoloStoryboardAssetMap.get(variant.key) || null : null
        const videoAsset = variant?.key ? getLatestVideoAsset(variant.key) : null
        const keyframeJob = variant?.key
          ? (generationQueue || []).find((job) => (
              job?.yolo?.stage === 'storyboard'
              && job?.yolo?.key === variant.key
              && NON_TERMINAL_JOB_STATUSES.includes(job.status)
            )) || null
          : null
        const videoJob = variant?.key
          ? (generationQueue || []).find((job) => (
              job?.yolo?.stage === 'video'
              && (job?.yolo?.variantKey === variant.key || job?.yolo?.key === variant.key || String(job?.yolo?.key || '').startsWith(`${variant.key}::`))
              && NON_TERMINAL_JOB_STATUSES.includes(job.status)
            )) || null
          : null
        if (keyframeAsset) readyKeyframeCount += 1
        if (videoAsset) readyVideoCount += 1
        if (keyframeJob) activeKeyframeCount += 1
        if (videoJob) activeVideoCount += 1
        return {
          sceneId,
          shotId,
          index: shotIndex,
          label: shot?.scriptShotLabel || shot?.label || '',
          shotType: shot?.musicShotType || variant?.musicShotType || '',
          audioStart: Number(shot?.audioStart) || 0,
          durationSeconds: Number(shot?.length || shot?.durationSeconds || variant?.durationSeconds) || 0,
          keyframePrompt: String(shot?.imageBeat || shot?.referenceImagePrompt || shot?.beat || variant?.keyframePrompt || ''),
          motionPrompt: String(shot?.shotPrompt || shot?.videoBeat || shot?.beat || variant?.videoPrompt || ''),
          camera: String(shot?.camera || shot?.cameraDirection || ''),
          artist: String(shot?.artist || ''),
          variantKey: variant?.key || '',
          keyframe: keyframeAsset ? {
            assetId: keyframeAsset.id,
            name: keyframeAsset.name || '',
            workflowId: String(keyframeAsset?.yolo?.storyboardWorkflowId || keyframeAsset.workflowId || ''),
            createdAt: keyframeAsset.createdAt || null,
          } : null,
          video: videoAsset ? {
            assetId: videoAsset.id,
            name: videoAsset.name || '',
            workflowId: String(videoAsset?.yolo?.workflowId || videoAsset.workflowId || ''),
            createdAt: videoAsset.createdAt || null,
          } : null,
          activeKeyframeJob: keyframeJob ? {
            id: keyframeJob.id,
            status: keyframeJob.status,
            progress: Number(keyframeJob.progress) || 0,
          } : null,
          activeVideoJob: videoJob ? {
            id: videoJob.id,
            status: videoJob.status,
            progress: Number(videoJob.progress) || 0,
            workflowId: videoJob.workflowId || '',
          } : null,
        }
      }),
    }))

    return {
      planIsStale: Boolean(yoloActivePlanIsStale),
      connected: Boolean(isConnected),
      selectedKeyframeWorkflow: {
        id: String(yoloStoryboardWorkflowId || ''),
        label: getWorkflowDisplayLabel(yoloStoryboardWorkflowId) || String(yoloStoryboardWorkflowId || ''),
      },
      selectedVideoWorkflows: (yoloSelectedVideoWorkflowIds || []).map((id) => ({
        id,
        label: getWorkflowDisplayLabel(id) || id,
      })),
      output: {
        imageResolution: {
          width: Number(effectiveImageResolution?.width) || null,
          height: Number(effectiveImageResolution?.height) || null,
        },
        videoResolution: {
          width: Number(resolution?.width) || null,
          height: Number(resolution?.height) || null,
        },
        videoFps: Number(yoloVideoFps) || null,
      },
      audio: yoloMusicAudioAsset ? {
        assetId: yoloMusicAudioAsset.id,
        name: yoloMusicAudioAsset.name || '',
        kind: yoloMusicAudioKind || '',
        durationSeconds: Number(yoloMusicSongDurationSeconds || yoloMusicAudioAsset?.duration) || null,
      } : null,
      summary: {
        sceneCount: scenes.length,
        shotCount,
        readyKeyframeCount,
        missingKeyframeCount: Math.max(0, shotCount - readyKeyframeCount),
        readyVideoCount,
        missingVideoCount: Math.max(0, shotCount - readyVideoCount),
        activeKeyframeCount,
        activeVideoCount,
      },
      scenes,
    }
  }, [
    assets,
    effectiveImageResolution,
    generationQueue,
    isConnected,
    isYoloMusicMode,
    resolution,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloMusicAudioAsset,
    yoloMusicAudioKind,
    yoloMusicSongDurationSeconds,
    yoloSelectedVideoWorkflowIds,
    yoloStoryboardAssetMap,
    yoloStoryboardWorkflowId,
    yoloVideoFps,
  ])

  const buildMcpMusicVideoVideoReport = useCallback((sceneId, shotId) => {
    const targetSceneId = String(sceneId || '').trim()
    const targetShotId = String(shotId || '').trim()
    if (!targetSceneId || !targetShotId) {
      throw new Error('Both sceneId and shotId are required.')
    }
    if (!isYoloMusicMode) {
      throw new Error('Open the Music Video workflow in Director before inspecting a Step 5 video.')
    }
    if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) {
      throw new Error('The Music Video workflow does not have a parsed director script yet.')
    }

    const scene = yoloActivePlan.find((entry) => String(entry?.id || '') === targetSceneId)
    const shot = scene?.shots?.find((entry) => String(entry?.id || '') === targetShotId)
    const variants = flattenYoloPlanVariants(yoloActivePlan)
      .filter((variant) => variant.sceneId === targetSceneId && variant.shotId === targetShotId)
    if (!scene || !shot || variants.length === 0) {
      throw new Error(`No Music Video video variants found for ${targetSceneId} ${targetShotId}.`)
    }

    const selectedWorkflowIds = Array.from(new Set(
      (yoloSelectedVideoWorkflowIds || []).map((id) => String(id || '').trim()).filter(Boolean)
    ))
    const summarizeImageAsset = (asset) => asset ? {
      id: asset.id,
      name: asset.name || '',
      absolutePath: asset.absolutePath || '',
      createdAt: asset.createdAt || null,
      width: Number(asset.width ?? asset.settings?.width) || null,
      height: Number(asset.height ?? asset.settings?.height) || null,
      workflowId: String(asset?.yolo?.storyboardWorkflowId || asset.workflowId || ''),
    } : null
    const summarizeVideoAsset = (asset) => asset ? {
      id: asset.id,
      name: asset.name || '',
      absolutePath: asset.absolutePath || '',
      createdAt: asset.createdAt || null,
      width: Number(asset.width ?? asset.settings?.width) || null,
      height: Number(asset.height ?? asset.settings?.height) || null,
      durationSeconds: Number(asset.duration ?? asset.settings?.duration) || null,
      fps: Number(asset.fps ?? asset.settings?.fps) || null,
      workflowId: String(asset?.yolo?.workflowId || asset.workflowId || ''),
      posterPath: String(asset?.poster?.posterPath || ''),
    } : null

    const variantReports = []
    for (const variant of variants) {
      const keyframeAsset = yoloStoryboardAssetMap.get(variant.key) || null
      for (const workflowId of selectedWorkflowIds) {
        const scopedKey = `${variant.key}::${workflowId}`
        const activeJobs = (generationQueue || [])
          .filter((job) => (
            job?.yolo?.stage === 'video'
            && (
              job?.yolo?.key === scopedKey
              || (
                job?.yolo?.variantKey === variant.key
                && (!job?.yolo?.workflowId || job?.yolo?.workflowId === workflowId)
              )
            )
            && NON_TERMINAL_JOB_STATUSES.includes(job.status)
          ))
          .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
        const assetHistory = (assets || [])
          .filter((asset) => (
            asset?.type === 'video'
            && asset?.yolo?.mode === 'music'
            && asset?.yolo?.stage === 'video'
            && (
              asset?.yolo?.key === scopedKey
              || (
                (asset?.yolo?.variantKey === variant.key || asset?.yolo?.key === variant.key)
                && (!asset?.yolo?.workflowId || asset?.yolo?.workflowId === workflowId)
              )
            )
          ))
          .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
          .slice(0, 10)
          .map(summarizeVideoAsset)
        const durationOptions = getVideoDurationPresets(workflowId)
        const requestedDuration = Number(shot?.length || shot?.durationSeconds || variant?.durationSeconds) || 3
        const mappedDuration = durationOptions.reduce((closest, candidate) => (
          Math.abs(candidate - requestedDuration) < Math.abs(closest - requestedDuration) ? candidate : closest
        ), durationOptions[0])
        const customFpsWorkflowIds = new Set(['wan22-i2v', 'ltx23-i2v', 'ltx23-ia2v', 'ltx23-id-lora', MUSIC_VIDEO_SHOT_WORKFLOW_ID, CUSTOM_MUSIC_VIDEO_WORKFLOW_ID])
        variantReports.push({
          key: variant.key,
          scopedKey,
          angle: variant.angle || '',
          take: variant.take || 1,
          workflowId,
          workflowLabel: getWorkflowDisplayLabel(workflowId) || workflowId,
          prompt: String(shot?.shotPrompt || shot?.videoBeat || shot?.beat || variant?.videoPrompt || variant?.prompt || ''),
          audioStart: Number(shot?.audioStart) || 0,
          requestedDurationSeconds: requestedDuration,
          mappedDurationSeconds: mappedDuration,
          requestedFps: customFpsWorkflowIds.has(workflowId) ? (Number(yoloVideoFps) || 24) : null,
          inputKeyframe: summarizeImageAsset(keyframeAsset),
          activeJob: activeJobs[0] ? {
            id: activeJobs[0].id,
            status: activeJobs[0].status,
            progress: Number(activeJobs[0].progress) || 0,
            workflowId: activeJobs[0].workflowId || '',
            workflowLabel: activeJobs[0].workflowLabel || '',
            error: activeJobs[0].error || '',
          } : null,
          latestAsset: assetHistory[0] || null,
          assetHistory,
        })
      }
    }

    const blockedReasons = []
    if (!isConnected) blockedReasons.push('ComfyUI is not connected.')
    if (yoloActivePlanIsStale) blockedReasons.push('The director script changed. Press Use the changes in the Director Script step before remaking videos.')
    if (selectedWorkflowIds.length === 0) blockedReasons.push('No Step 5 video workflow is selected.')
    if (
      selectedWorkflowIds.includes(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
      && !yoloMusicCustomVideoValidation?.ok
    ) {
      blockedReasons.push(
        yoloMusicCustomVideoValidation?.message
          || 'The selected custom video workflow is not ready.'
      )
    }
    for (const variant of variantReports) {
      if (!variant.inputKeyframe) blockedReasons.push(`${variant.key} needs a generated Step 4 keyframe first.`)
      if (variant.activeJob) blockedReasons.push(`${variant.scopedKey} is already ${variant.activeJob.status}.`)
      if ([MUSIC_VIDEO_SHOT_WORKFLOW_ID, MINIMAX_H3_LOCAL_WORKFLOW_ID, MINIMAX_H3_CLOUD_WORKFLOW_ID, MINIMAX_H3_LIP_SYNC_WORKFLOW_ID].includes(variant.workflowId) && !yoloMusicAudioAsset) {
        blockedReasons.push(`${variant.workflowLabel} needs the song audio asset from Step 1.`)
      }
    }

    return {
      sceneId: targetSceneId,
      shotId: targetShotId,
      sceneLabel: scene.label || '',
      shotLabel: shot.scriptShotLabel || shot.label || '',
      shotType: shot.musicShotType || variants[0]?.musicShotType || '',
      motionPrompt: String(shot?.shotPrompt || shot?.videoBeat || shot?.beat || variants[0]?.videoPrompt || ''),
      selectedWorkflowIds,
      resolution: {
        width: Number(resolution?.width) || null,
        height: Number(resolution?.height) || null,
      },
      connected: Boolean(isConnected),
      planIsStale: Boolean(yoloActivePlanIsStale),
      variantCount: variantReports.length,
      canRegenerate: blockedReasons.length === 0,
      blockedReasons: Array.from(new Set(blockedReasons)),
      variants: variantReports,
    }
  }, [
    assets,
    generationQueue,
    isConnected,
    isYoloMusicMode,
    resolution,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloMusicAudioAsset,
    yoloMusicCustomVideoValidation,
    yoloSelectedVideoWorkflowIds,
    yoloStoryboardAssetMap,
    yoloVideoFps,
  ])

  const buildMcpMusicVideoSessionReport = useCallback(() => {
    const summarizeProjectAsset = (asset) => asset ? {
      id: asset.id,
      name: asset.name || '',
      type: asset.type || '',
      durationSeconds: Number(asset.duration ?? asset.settings?.duration) || null,
      width: Number(asset.width ?? asset.settings?.width) || null,
      height: Number(asset.height ?? asset.settings?.height) || null,
      createdAt: asset.createdAt || asset.imported || null,
    } : null
    const summarizePass = (entry, active = false) => ({
      id: entry.id,
      label: entry.label || '',
      passType: entry.passType || 'alt_performance',
      variantDescriptor: entry.variantDescriptor || '',
      active,
      hasScript: Boolean(String(entry.script || '').trim()),
      scriptLength: String(entry.script || '').length,
      sceneCount: Array.isArray(entry.plan) ? entry.plan.length : 0,
      shotCount: Array.isArray(entry.plan)
        ? entry.plan.reduce((count, scene) => count + (Array.isArray(scene?.shots) ? scene.shots.length : 0), 0)
        : 0,
      planIsStale: Boolean(yoloMusicAltPlanStaleness[entry.id]),
    })
    const lyricsText = String(yoloMusicLyrics || '')
    const providedLyricsText = String(yoloMusicProvidedLyrics || '')
    return {
      active: Boolean(isYoloMusicMode),
      agentSession: normalizeMusicVideoAgentSession(yoloMusicAgentSession),
      song: {
        asset: summarizeProjectAsset(yoloMusicAudioAsset),
        audioKind: yoloMusicAudioKind,
        asrLanguage: yoloMusicAsrLanguage,
        targetDurationSeconds: Number(yoloMusicTargetDuration) || null,
        detectedDurationSeconds: Number(yoloMusicSongDurationSeconds) || null,
        alignProvidedLyrics: Boolean(yoloMusicAlignProvidedLyrics),
        providedLyrics: providedLyricsText,
        lyricsOrSrt: lyricsText,
        lyricsFormat: detectTimedLyricsFormat(lyricsText) || (providedLyricsText ? 'plain' : 'empty'),
        transcriptionRunning: Boolean(yoloMusicTranscribingSrt),
        transcriptionStatus: yoloMusicTranscriptionStatus || '',
      },
      creativeDirection: {
        concept: yoloMusicConcept || '',
        styleNotes: yoloMusicStyleNotes || '',
      },
      cast: (yoloMusicCast || []).map((entry) => ({
        ...entry,
        asset: summarizeProjectAsset(assets.find((asset) => asset?.id === entry?.assetId) || null),
      })),
      workflows: {
        keyframe: {
          id: yoloMusicKeyframeWorkflowId,
          label: getWorkflowDisplayLabel(yoloMusicKeyframeWorkflowId) || yoloMusicKeyframeWorkflowId,
        },
        video: {
          id: yoloMusicVideoWorkflowId,
          label: getWorkflowDisplayLabel(yoloMusicVideoWorkflowId) || yoloMusicVideoWorkflowId,
        },
      },
      output: {
        width: Number(resolution?.width) || null,
        height: Number(resolution?.height) || null,
        imageWidth: Number(effectiveImageResolution?.width) || null,
        imageHeight: Number(effectiveImageResolution?.height) || null,
        fps: Number(yoloVideoFps) || null,
      },
      director: {
        activePassId: yoloMusicActiveScriptId || 'master',
        master: {
          id: 'master',
          label: 'Master Performance',
          active: !yoloMusicActiveScriptId,
          hasScript: Boolean(String(yoloMusicScript || '').trim()),
          scriptLength: String(yoloMusicScript || '').length,
          sceneCount: yoloMusicPlan.length,
          shotCount: yoloMusicPlan.reduce((count, scene) => count + (Array.isArray(scene?.shots) ? scene.shots.length : 0), 0),
          planIsStale: Boolean(yoloMusicPlanIsStale),
        },
        passes: yoloMusicAltScripts.map((entry) => summarizePass(entry, entry.id === yoloMusicActiveScriptId)),
        activePlanSceneCount: yoloActivePlan.length,
        activePlanShotCount: yoloActivePlan.reduce((count, scene) => count + (Array.isArray(scene?.shots) ? scene.shots.length : 0), 0),
        activePlanIsStale: Boolean(yoloActivePlanIsStale),
        warnings: yoloMusicActiveTargetPlanWarnings,
      },
      queue: {
        activeJobCount: generationQueue.filter((job) => NON_TERMINAL_JOB_STATUSES.includes(job?.status)).length,
        musicVideoJobCount: generationQueue.filter((job) => job?.yolo?.mode === 'music').length,
      },
      project: {
        name: currentProject?.name || '',
        path: typeof currentProjectHandle === 'string' ? currentProjectHandle : null,
      },
    }
  }, [
    assets,
    currentProject?.name,
    currentProjectHandle,
    effectiveImageResolution,
    generationQueue,
    isYoloMusicMode,
    resolution,
    yoloActivePlan,
    yoloActivePlanIsStale,
    yoloMusicActiveScriptId,
    yoloMusicAgentSession,
    yoloMusicAlignProvidedLyrics,
    yoloMusicAltPlanStaleness,
    yoloMusicAltScripts,
    yoloMusicAsrLanguage,
    yoloMusicAudioAsset,
    yoloMusicAudioKind,
    yoloMusicCast,
    yoloMusicConcept,
    yoloMusicKeyframeWorkflowId,
    yoloMusicLyrics,
    yoloMusicPlan,
    yoloMusicPlanIsStale,
    yoloMusicProvidedLyrics,
    yoloMusicSongDurationSeconds,
    yoloMusicStyleNotes,
    yoloMusicTargetDuration,
    yoloMusicTranscribingSrt,
    yoloMusicTranscriptionStatus,
    yoloMusicVideoWorkflowId,
    yoloMusicActiveTargetPlanWarnings,
    yoloMusicScript,
    yoloVideoFps,
  ])

  const resolveMcpMusicVideoShotTargets = useCallback((detail = {}, stage = 'keyframe') => {
    const allShots = []
    for (const scene of yoloActivePlan || []) {
      for (const shot of scene?.shots || []) {
        allShots.push({
          sceneId: String(scene?.id || ''),
          shotId: String(shot?.id || ''),
          label: shot?.scriptShotLabel || shot?.label || '',
        })
      }
    }
    const scope = String(detail.scope || 'missing').trim().toLowerCase()
    if (!['missing', 'all', 'selected'].includes(scope)) {
      throw new Error('scope must be missing, all, or selected.')
    }
    if (scope === 'selected') {
      const requested = Array.isArray(detail.shots) ? detail.shots : []
      const requestedKeys = new Set(requested.map((shot) => `${shot?.sceneId || ''}|${shot?.shotId || ''}`))
      const targets = allShots.filter((shot) => requestedKeys.has(`${shot.sceneId}|${shot.shotId}`))
      if (targets.length !== requestedKeys.size) {
        throw new Error('One or more selected sceneId/shotId pairs were not found in the active Music Video plan.')
      }
      return { scope, targets }
    }
    if (scope === 'all') return { scope, targets: allShots }

    const report = buildMcpMusicVideoPlanReport()
    const targets = report.scenes.flatMap((scene) => scene.shots
      .filter((shot) => stage === 'video' ? !shot.video : !shot.keyframe)
      .map((shot) => ({ sceneId: shot.sceneId, shotId: shot.shotId, label: shot.label || '' })))
    return { scope, targets }
  }, [buildMcpMusicVideoPlanReport, yoloActivePlan])

  useEffect(() => {
    const eventName = 'comfystudio-mcp-music-video-workflow'
    const handler = async (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : () => {}
      const operation = String(detail.operation || '').trim().toLowerCase()
      try {
        if (operation === 'get-session') {
          respond({
            success: true,
            operation,
            session: buildMcpMusicVideoSessionReport(),
            message: 'Read the current Music Video creation session.',
          })
          return
        }
        if (operation === 'configure') {
          const previewOnly = detail.previewOnly !== false
          const changes = {}
          let nextAudioAsset = yoloMusicAudioAsset
          if (Object.prototype.hasOwnProperty.call(detail, 'audioAssetId')) {
            nextAudioAsset = detail.audioAssetId
              ? assets.find((asset) => asset?.id === detail.audioAssetId) || null
              : null
            if (detail.audioAssetId && !nextAudioAsset) throw new Error(`Audio asset ${detail.audioAssetId} was not found.`)
            if (nextAudioAsset && nextAudioAsset.type !== 'audio') throw new Error('audioAssetId must reference an audio asset.')
            changes.audioAssetId = nextAudioAsset?.id || null
          }
          const nextAudioKind = Object.prototype.hasOwnProperty.call(detail, 'audioKind')
            ? String(detail.audioKind || '').trim()
            : yoloMusicAudioKind
          if (!['mixed_track', 'vocal_stem', 'instrumental'].includes(nextAudioKind)) {
            throw new Error('audioKind must be mixed_track, vocal_stem, or instrumental.')
          }
          if (Object.prototype.hasOwnProperty.call(detail, 'audioKind')) changes.audioKind = nextAudioKind

          const nextKeyframeWorkflowId = Object.prototype.hasOwnProperty.call(detail, 'keyframeWorkflowId')
            ? String(detail.keyframeWorkflowId || '').trim()
            : yoloMusicKeyframeWorkflowId
          if (!YOLO_MUSIC_KEYFRAME_WORKFLOW_OPTIONS.some((option) => option.id === nextKeyframeWorkflowId)) {
            throw new Error(`Unsupported Music Video keyframe workflow: ${nextKeyframeWorkflowId || 'empty'}.`)
          }
          if (Object.prototype.hasOwnProperty.call(detail, 'keyframeWorkflowId')) changes.keyframeWorkflowId = nextKeyframeWorkflowId

          const nextVideoWorkflowId = Object.prototype.hasOwnProperty.call(detail, 'videoWorkflowId')
            ? String(detail.videoWorkflowId || '').trim()
            : yoloMusicVideoWorkflowId
          if (!YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS.some((option) => option.id === nextVideoWorkflowId)) {
            throw new Error(`Unsupported Music Video video workflow: ${nextVideoWorkflowId || 'empty'}.`)
          }
          if (Object.prototype.hasOwnProperty.call(detail, 'videoWorkflowId')) changes.videoWorkflowId = nextVideoWorkflowId

          const aspect = String(detail.aspectRatio || '').trim()
          const preset = String(detail.resolutionPreset || '').trim()
          let nextResolution = null
          if (Number(detail.width) > 0 && Number(detail.height) > 0) {
            nextResolution = {
              width: Math.max(16, Math.round(Number(detail.width))),
              height: Math.max(16, Math.round(Number(detail.height))),
            }
          } else if (aspect || preset) {
            const effectiveAspect = aspect || (
              Number(resolution?.height) > Number(resolution?.width)
                ? 'vertical_9x16'
                : Number(resolution?.height) === Number(resolution?.width)
                  ? 'square_1x1'
                  : 'landscape_16x9'
            )
            const effectivePreset = preset || (Math.max(Number(resolution?.width), Number(resolution?.height)) > 1280 ? '1080p' : '720p')
            if (!['landscape_16x9', 'vertical_9x16', 'square_1x1'].includes(effectiveAspect)) {
              throw new Error('aspectRatio must be landscape_16x9, vertical_9x16, or square_1x1.')
            }
            if (!['720p', '1080p'].includes(effectivePreset)) {
              throw new Error('resolutionPreset must be 720p or 1080p.')
            }
            const longEdge = effectivePreset === '1080p' ? 1920 : 1280
            const shortEdge = effectivePreset === '1080p' ? 1080 : 720
            nextResolution = effectiveAspect === 'vertical_9x16'
              ? { width: shortEdge, height: longEdge }
              : effectiveAspect === 'square_1x1'
                ? { width: shortEdge, height: shortEdge }
                : { width: longEdge, height: shortEdge }
          }
          if (nextResolution) changes.resolution = nextResolution

          const nextFps = Object.prototype.hasOwnProperty.call(detail, 'fps') ? Number(detail.fps) : Number(yoloVideoFps)
          if (![24, 25, 30].includes(nextFps)) throw new Error('fps must be 24, 25, or 30.')
          if (Object.prototype.hasOwnProperty.call(detail, 'fps')) changes.fps = nextFps

          const textUpdates = [
            ['asrLanguage', yoloMusicAsrLanguage],
            ['lyricsOrSrt', yoloMusicLyrics],
            ['providedLyrics', yoloMusicProvidedLyrics],
            ['concept', yoloMusicConcept],
            ['styleNotes', yoloMusicStyleNotes],
          ]
          for (const [key, currentValue] of textUpdates) {
            if (Object.prototype.hasOwnProperty.call(detail, key)) changes[key] = String(detail[key] ?? currentValue)
          }
          if (Object.prototype.hasOwnProperty.call(detail, 'alignProvidedLyrics')) {
            changes.alignProvidedLyrics = Boolean(detail.alignProvidedLyrics)
          }
          if (Object.prototype.hasOwnProperty.call(detail, 'targetDurationSeconds')) {
            const value = Number(detail.targetDurationSeconds)
            if (!Number.isFinite(value) || value <= 0) throw new Error('targetDurationSeconds must be greater than zero.')
            changes.targetDurationSeconds = value
          }
          changes.activate = detail.activate !== false

          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              changes,
              current: buildMcpMusicVideoSessionReport(),
              message: 'Previewed the Music Video configuration. No settings were changed.',
            })
            return
          }

          if (changes.activate) {
            setGenerationMode('yolo')
            setYoloCreationType('music')
          }
          if (Object.prototype.hasOwnProperty.call(changes, 'audioAssetId')) setYoloMusicAudioAssetId(changes.audioAssetId)
          if (Object.prototype.hasOwnProperty.call(changes, 'audioKind')) setYoloMusicAudioKind(changes.audioKind)
          if (Object.prototype.hasOwnProperty.call(changes, 'asrLanguage')) setYoloMusicAsrLanguage(changes.asrLanguage)
          if (Object.prototype.hasOwnProperty.call(changes, 'lyricsOrSrt')) setYoloMusicLyrics(changes.lyricsOrSrt)
          if (Object.prototype.hasOwnProperty.call(changes, 'providedLyrics')) setYoloMusicProvidedLyrics(changes.providedLyrics)
          if (Object.prototype.hasOwnProperty.call(changes, 'alignProvidedLyrics')) setYoloMusicAlignProvidedLyrics(changes.alignProvidedLyrics)
          if (Object.prototype.hasOwnProperty.call(changes, 'concept')) setYoloMusicConcept(changes.concept)
          if (Object.prototype.hasOwnProperty.call(changes, 'styleNotes')) setYoloMusicStyleNotes(changes.styleNotes)
          if (Object.prototype.hasOwnProperty.call(changes, 'targetDurationSeconds')) setYoloMusicTargetDuration(changes.targetDurationSeconds)
          if (Object.prototype.hasOwnProperty.call(changes, 'keyframeWorkflowId')) setYoloMusicKeyframeWorkflowId(changes.keyframeWorkflowId)
          if (Object.prototype.hasOwnProperty.call(changes, 'videoWorkflowId')) setYoloMusicVideoWorkflowId(changes.videoWorkflowId)
          if (changes.resolution) {
            setResolution(changes.resolution)
            setImageResolution(changes.resolution)
          }
          if (Object.prototype.hasOwnProperty.call(changes, 'fps')) {
            setFps(changes.fps)
            setYoloVideoFps(changes.fps)
          }
          setFormError(null)
          respond({
            success: true,
            previewOnly: false,
            operation,
            changes,
            message: 'Updated the Music Video setup in the Director workspace.',
          })
          return
        }
        if (operation === 'update-session') {
          const previewOnly = detail.previewOnly !== false
          const current = normalizeMusicVideoAgentSession(yoloMusicAgentSession)
          const mode = String(detail.mode || 'merge').trim().toLowerCase()
          if (!['merge', 'replace'].includes(mode)) throw new Error('mode must be merge or replace.')
          const patch = detail.session && typeof detail.session === 'object' ? detail.session : detail
          const next = normalizeMusicVideoAgentSession({
            ...(mode === 'replace' ? {} : current),
            ...patch,
            updatedAt: Date.now(),
          })
          if (!previewOnly) setYoloMusicAgentSession(next)
          respond({
            success: true,
            previewOnly,
            operation,
            before: current,
            session: next,
            message: previewOnly
              ? 'Previewed the Music Video agent-session update.'
              : 'Saved the Music Video agent-session checkpoint.',
          })
          return
        }
        if (operation === 'manage-cast') {
          const previewOnly = detail.previewOnly !== false
          const action = String(detail.action || '').trim().toLowerCase()
          if (!['add', 'update', 'remove', 'replace', 'clear'].includes(action)) {
            throw new Error('action must be add, update, remove, replace, or clear.')
          }
          const normalizeEntry = (entry = {}, index = 0, fallback = {}) => {
            const assetId = Object.prototype.hasOwnProperty.call(entry, 'assetId')
              ? (entry.assetId || null)
              : (fallback.assetId || null)
            const asset = assetId ? assets.find((item) => item?.id === assetId) || null : null
            if (assetId && !asset) throw new Error(`Cast image asset ${assetId} was not found.`)
            if (asset && asset.type !== 'image') throw new Error(`Cast asset ${assetId} must be an image.`)
            const label = String(entry.label ?? entry.name ?? fallback.label ?? '').trim()
            const slug = normalizeCastSlug(String(entry.slug ?? fallback.slug ?? label))
            return {
              id: String(entry.id || fallback.id || `cast-${Date.now()}-${index}`),
              slug,
              label,
              assetId,
              role: String(entry.role ?? fallback.role ?? (index === 0 ? 'lead' : 'co_lead')).trim() || 'lead',
              notes: String(entry.notes ?? fallback.notes ?? '').trim().slice(0, 500),
            }
          }
          let nextCast = [...(yoloMusicCast || [])]
          if (action === 'clear') nextCast = []
          if (action === 'replace') {
            if (!Array.isArray(detail.entries)) throw new Error('entries is required when action is replace.')
            nextCast = detail.entries.map((entry, index) => normalizeEntry(entry, index))
          }
          if (action === 'add') {
            nextCast.push(normalizeEntry(detail.entry || detail, nextCast.length))
          }
          if (action === 'update') {
            const castId = String(detail.castId || detail.entry?.id || '').trim()
            const index = nextCast.findIndex((entry) => entry.id === castId)
            if (index < 0) throw new Error(`Cast member ${castId || 'unknown'} was not found.`)
            nextCast[index] = normalizeEntry(detail.entry || detail, index, nextCast[index])
          }
          if (action === 'remove') {
            const castId = String(detail.castId || '').trim()
            if (!nextCast.some((entry) => entry.id === castId)) throw new Error(`Cast member ${castId || 'unknown'} was not found.`)
            nextCast = nextCast.filter((entry) => entry.id !== castId)
          }
          if (!previewOnly) {
            setYoloMusicCast(nextCast)
            setYoloMusicArtistAssetId(nextCast[0]?.assetId || null)
          }
          respond({
            success: true,
            previewOnly,
            operation,
            action,
            cast: nextCast,
            message: previewOnly ? 'Previewed the Music Video cast update.' : 'Updated the Music Video cast.',
          })
          return
        }
        if (operation === 'queue-character-asset') {
          const previewOnly = detail.previewOnly !== false
          const stage = String(detail.stage || 'portrait').trim().toLowerCase()
          if (!['portrait', 'character_sheet'].includes(stage)) {
            throw new Error('stage must be portrait or character_sheet.')
          }
          const inputAssetId = String(detail.inputAssetId || '').trim()
          const inputAsset = inputAssetId ? assets.find((asset) => asset?.id === inputAssetId) || null : null
          if (stage === 'character_sheet' && !inputAsset) throw new Error('inputAssetId is required for a character sheet.')
          if (inputAsset && inputAsset.type !== 'image') throw new Error('inputAssetId must reference an image asset.')
          const name = String(detail.name || 'Character').trim()
          const assetPrefix = normalizeCastSlug(detail.assetPrefix || name) || 'person'
          const workflowId = stage === 'portrait' ? 'z-image-turbo' : 'multi-angles'
          const promptText = String(detail.prompt || '').trim() || (
            stage === 'portrait'
              ? `${name} cinematic portrait, clean single character reference image`
              : `${name} character sheet with front, side, 3/4, expressions, and wardrobe consistency.`
          )
          const plan = {
            stage,
            workflowId,
            workflowLabel: stage === 'portrait' ? 'Z Image Turbo' : 'Multiple Angles (Characters)',
            prompt: promptText,
            inputAssetId: inputAsset?.id || null,
            assetPrefix,
            resolution: {
              width: Math.max(16, Math.round(Number(detail.width) || Number(imageResolution?.width) || 1024)),
              height: Math.max(16, Math.round(Number(detail.height) || Number(imageResolution?.height) || 1024)),
            },
          }
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              plan,
              message: `Previewed the ${stage === 'portrait' ? 'portrait' : 'character sheet'} generation. Nothing was queued.`,
            })
            return
          }
          if (!isConnected) throw new Error('ComfyUI is not connected.')
          const job = queuePeopleWizardJob({
            workflowId,
            workflowLabel: plan.workflowLabel,
            prompt: promptText,
            negativePrompt: String(detail.negativePrompt || '').trim(),
            seed: detail.seed,
            resolution: plan.resolution,
            needsImage: stage === 'character_sheet',
            inputAssetId: inputAsset?.id || null,
            peopleWizard: {
              stage: stage === 'portrait' ? 'image' : 'sheet',
              baseAssetId: inputAsset?.id || null,
              autoCreateAngleSheet: stage === 'character_sheet',
              assetPrefix,
              source: 'mcp',
            },
          })
          respond({
            success: true,
            previewOnly: false,
            operation,
            plan,
            job: { id: job.id, status: job.status, workflowId: job.workflowId },
            message: `Queued ${plan.workflowLabel} for ${name}.`,
          })
          return
        }
        if (operation === 'manage-pass') {
          const previewOnly = detail.previewOnly !== false
          const action = String(detail.action || '').trim().toLowerCase()
          if (!['create', 'update', 'remove', 'activate'].includes(action)) {
            throw new Error('action must be create, update, remove, or activate.')
          }
          let nextPasses = [...yoloMusicAltScripts]
          let nextActiveId = yoloMusicActiveScriptId
          let affectedPass = null
          const targetId = String(detail.passId || '').trim()
          if (action === 'create') {
            const passType = String(detail.passType || 'alt_performance').trim()
            if (!['alt_performance', 'environmental_broll', 'detail_broll'].includes(passType)) {
              throw new Error('passType must be alt_performance, environmental_broll, or detail_broll.')
            }
            affectedPass = {
              id: targetId || `alt-script-${Date.now()}-${nextPasses.length}`,
              passType,
              label: String(detail.label || (
                passType === 'environmental_broll' ? 'Environmental B-roll'
                  : passType === 'detail_broll' ? 'Detail B-roll'
                    : `Alt Performance ${nextPasses.filter((entry) => entry.passType === 'alt_performance').length + 1}`
              )).trim().slice(0, 80),
              variantDescriptor: String(detail.variantDescriptor || '').trim(),
              script: String(detail.script || ''),
              createdAt: Date.now(),
              plan: [],
              planSignature: '',
              planWarnings: [],
            }
            nextPasses.push(affectedPass)
            if (detail.activate !== false) nextActiveId = affectedPass.id
          } else if (action === 'activate' && (targetId === 'master' || !targetId)) {
            nextActiveId = null
          } else {
            const index = nextPasses.findIndex((entry) => entry.id === targetId)
            if (index < 0) throw new Error(`Music Video pass ${targetId || 'unknown'} was not found.`)
            if (action === 'remove') {
              affectedPass = nextPasses[index]
              nextPasses.splice(index, 1)
              if (nextActiveId === targetId) nextActiveId = null
            } else if (action === 'activate') {
              affectedPass = nextPasses[index]
              nextActiveId = targetId
            } else {
              const patch = detail.pass && typeof detail.pass === 'object' ? detail.pass : detail
              const passType = String(patch.passType ?? nextPasses[index].passType)
              if (!['alt_performance', 'environmental_broll', 'detail_broll'].includes(passType)) {
                throw new Error('passType must be alt_performance, environmental_broll, or detail_broll.')
              }
              affectedPass = {
                ...nextPasses[index],
                passType,
                label: String(patch.label ?? nextPasses[index].label).trim().slice(0, 80),
                variantDescriptor: String(patch.variantDescriptor ?? nextPasses[index].variantDescriptor).trim(),
                script: String(patch.script ?? nextPasses[index].script),
                plan: Object.prototype.hasOwnProperty.call(patch, 'script') ? [] : nextPasses[index].plan,
                planSignature: Object.prototype.hasOwnProperty.call(patch, 'script') ? '' : nextPasses[index].planSignature,
                planWarnings: Object.prototype.hasOwnProperty.call(patch, 'script') ? [] : nextPasses[index].planWarnings,
              }
              nextPasses[index] = affectedPass
            }
          }
          if (!previewOnly) {
            setYoloMusicAltScripts(nextPasses)
            setYoloMusicActiveScriptId(nextActiveId)
          }
          respond({
            success: true,
            previewOnly,
            operation,
            action,
            activePassId: nextActiveId || 'master',
            affectedPass,
            passes: nextPasses,
            message: previewOnly ? 'Previewed the Music Video pass update.' : 'Updated the Music Video pass library.',
          })
          return
        }
        if (operation === 'set-script') {
          const previewOnly = detail.previewOnly !== false
          const script = String(detail.script || '')
          if (!script.trim()) throw new Error('script is required.')
          const requestedTarget = String(detail.target || 'active').trim()
          const targetId = requestedTarget === 'master'
            ? null
            : requestedTarget === 'active'
              ? yoloMusicActiveScriptId
              : requestedTarget
          const targetPass = targetId ? yoloMusicAltScripts.find((entry) => entry.id === targetId) || null : null
          if (targetId && !targetPass) throw new Error(`Music Video pass ${targetId} was not found.`)
          const shouldParse = detail.parse !== false
          const parseResult = shouldParse ? buildMusicVideoPlanFromScript({
            script,
            lyrics: yoloMusicLyrics,
            concept: yoloMusicConcept,
            styleNotes: yoloMusicStyleNotes,
            targetDuration: yoloMusicTargetDuration,
            songDurationSeconds: yoloMusicSongDurationSeconds,
            cast: targetPass ? [] : yoloMusicResolvedCast,
            places: yoloMusicResolvedPlaces,
          }) : { scenes: [], warnings: [] }
          if (shouldParse && (!Array.isArray(parseResult.scenes) || parseResult.scenes.length === 0)) {
            throw new Error('Could not parse the director script. Each shot needs a Shot line plus Keyframe prompt and Motion prompt fields.')
          }
          const preview = {
            target: targetId || 'master',
            scriptLength: script.length,
            parse: shouldParse,
            sceneCount: parseResult.scenes?.length || 0,
            shotCount: (parseResult.scenes || []).reduce((count, scene) => count + (scene?.shots?.length || 0), 0),
            warnings: parseResult.warnings || [],
          }
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              preview,
              message: 'Previewed and validated the Music Video director script. No script was changed.',
            })
            return
          }
          if (targetId) {
            setYoloMusicAltScripts((previous) => previous.map((entry) => entry.id === targetId
              ? { ...entry, script, plan: [], planSignature: '', planWarnings: [] }
              : entry))
            setYoloMusicActiveScriptId(targetId)
          } else {
            setYoloMusicScript(script)
            setYoloMusicPlan([])
            setYoloMusicPlanSignature('')
            setYoloMusicPlanWarnings([])
            setYoloMusicActiveScriptId(null)
          }
          let parsedPlan = null
          if (shouldParse) {
            parsedPlan = buildYoloMusicPlan({
              target: targetId || 'master',
              scriptOverride: script,
            })
            if (!parsedPlan) throw new Error('The director script was saved but could not be parsed into a plan.')
            setDirectorSubTab('scene-shot')
          }
          respond({
            success: true,
            previewOnly: false,
            operation,
            preview,
            parsedSceneCount: parsedPlan?.length || 0,
            message: shouldParse
              ? `Saved and parsed the ${targetId ? 'coverage pass' : 'master'} director script.`
              : `Saved the ${targetId ? 'coverage pass' : 'master'} director script.`,
          })
          return
        }
        if (operation === 'update-shot') {
          const previewOnly = detail.previewOnly !== false
          const sceneId = String(detail.sceneId || '').trim()
          const shotId = String(detail.shotId || '').trim()
          const scene = yoloActivePlan.find((entry) => String(entry?.id || '') === sceneId)
          const shot = scene?.shots?.find((entry) => String(entry?.id || '') === shotId)
          if (!scene || !shot) throw new Error(`Music Video shot ${sceneId} ${shotId} was not found in the active plan.`)
          const patch = detail.patch && typeof detail.patch === 'object' ? detail.patch : detail
          const nextShot = { ...shot }
          if (Object.prototype.hasOwnProperty.call(patch, 'keyframePrompt')) nextShot.imageBeat = String(patch.keyframePrompt || '')
          if (Object.prototype.hasOwnProperty.call(patch, 'motionPrompt')) {
            nextShot.videoBeat = String(patch.motionPrompt || '')
            nextShot.shotPrompt = String(patch.motionPrompt || '')
            nextShot.beat = String(patch.motionPrompt || '')
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'camera')) {
            nextShot.camera = String(patch.camera || '')
            nextShot.cameraDirection = String(patch.camera || '')
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'shotType')) nextShot.musicShotType = String(patch.shotType || '')
          if (Object.prototype.hasOwnProperty.call(patch, 'audioStart')) {
            const value = Number(patch.audioStart)
            if (!Number.isFinite(value) || value < 0) throw new Error('audioStart must be zero or greater.')
            nextShot.audioStart = value
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'durationSeconds')) {
            const value = Number(patch.durationSeconds)
            if (!Number.isFinite(value) || value <= 0) throw new Error('durationSeconds must be greater than zero.')
            nextShot.durationSeconds = value
            nextShot.length = value
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'artist')) nextShot.artist = String(patch.artist || '')
          if (Object.prototype.hasOwnProperty.call(patch, 'referenceOverrideEnabled')) {
            nextShot.nanoBananaReferenceOverrideEnabled = Boolean(patch.referenceOverrideEnabled)
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'referenceAssetId1')) {
            nextShot.nanoBananaReferenceAssetId1 = String(patch.referenceAssetId1 || '')
          }
          if (Object.prototype.hasOwnProperty.call(patch, 'referenceAssetId2')) {
            nextShot.nanoBananaReferenceAssetId2 = String(patch.referenceAssetId2 || '')
          }
          if (!previewOnly) updateYoloShot(sceneId, shotId, nextShot)
          respond({
            success: true,
            previewOnly,
            operation,
            before: shot,
            shot: nextShot,
            message: previewOnly ? 'Previewed the Music Video shot update.' : `Updated ${sceneId} ${shotId} in the active Director plan.`,
          })
          return
        }
        if (operation === 'queue-keyframes' || operation === 'queue-videos') {
          if (!isYoloMusicMode) throw new Error('Open or activate Music Video Creation first.')
          if (!Array.isArray(yoloActivePlan) || yoloActivePlan.length === 0) throw new Error('Parse a Music Video director script first.')
          const stage = operation === 'queue-videos' ? 'video' : 'keyframe'
          const previewOnly = detail.previewOnly !== false
          const { scope, targets } = resolveMcpMusicVideoShotTargets(detail, stage)
          const plan = {
            stage,
            scope,
            targetCount: targets.length,
            targets,
            workflowIds: stage === 'video'
              ? (Array.isArray(detail.workflowIds) && detail.workflowIds.length > 0
                ? detail.workflowIds
                : yoloSelectedVideoWorkflowIds)
              : [String(detail.workflowId || yoloStoryboardWorkflowId)],
          }
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              plan,
              message: `Previewed ${targets.length} Music Video ${stage} target${targets.length === 1 ? '' : 's'}. Nothing was queued.`,
            })
            return
          }
          if (targets.length === 0) {
            respond({
              success: true,
              previewOnly: false,
              operation,
              plan,
              queuedCount: 0,
              message: `No missing Music Video ${stage}s need to be queued.`,
            })
            return
          }
          let queuedCount = 0
          if (stage === 'keyframe') {
            queuedCount = await handleQueueYoloShotStoryboards(targets, {
              storyboardWorkflowIdOverride: plan.workflowIds[0],
            })
          } else if (scope === 'missing') {
            queuedCount = Number(await handleQueueYoloVideos({
              skipConfirm: true,
              targetWorkflowIds: plan.workflowIds,
            })) || 0
          } else {
            for (const target of targets) {
              queuedCount += Number(await handleQueueYoloShotVideo(target.sceneId, target.shotId, {
                targetWorkflowIds: plan.workflowIds,
              })) || 0
            }
          }
          if (queuedCount <= 0) throw new Error(`Velorn did not queue any Music Video ${stage} jobs.`)
          respond({
            success: true,
            previewOnly: false,
            operation,
            plan,
            queuedCount,
            message: `Queued ${queuedCount} Music Video ${stage} job${queuedCount === 1 ? '' : 's'}.`,
          })
          return
        }
        if (operation === 'replace-keyframe' || operation === 'replace-video') {
          const isVideoReplacement = operation === 'replace-video'
          const previewOnly = detail.previewOnly !== false
          const sceneId = String(detail.sceneId || '').trim()
          const shotId = String(detail.shotId || '').trim()
          const assetId = String(detail.assetId || '').trim()
          const asset = assets.find((entry) => entry?.id === assetId) || null
          if (!asset) throw new Error(`Replacement asset ${assetId || 'unknown'} was not found.`)
          if (asset.type !== (isVideoReplacement ? 'video' : 'image')) {
            throw new Error(`Replacement asset must be a${isVideoReplacement ? ' video' : 'n image'}.`)
          }
          const report = isVideoReplacement
            ? buildMcpMusicVideoVideoReport(sceneId, shotId)
            : buildMcpMusicVideoKeyframeReport(sceneId, shotId)
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              report,
              replacementAsset: { id: asset.id, name: asset.name || '', type: asset.type },
              message: `Previewed replacing ${sceneId} ${shotId} with ${asset.name || asset.id}.`,
            })
            return
          }
          const addedAsset = isVideoReplacement
            ? await handleReplaceYoloMusicVideo({ sceneId, shotId, assetId, workflowId: detail.workflowId })
            : await handleReplaceYoloMusicKeyframe({ sceneId, shotId, assetId })
          respond({
            success: true,
            previewOnly: false,
            operation,
            asset: addedAsset ? { id: addedAsset.id, name: addedAsset.name || '', type: addedAsset.type } : null,
            message: `Replaced the Music Video ${isVideoReplacement ? 'video' : 'keyframe'} for ${sceneId} ${shotId}.`,
          })
          return
        }
        if (operation === 'transcribe-audio') {
          const previewOnly = detail.previewOnly !== false
          if (!yoloMusicAudioAsset) throw new Error('Select the song audio asset first.')
          const providedLyricsLines = getPlainMusicLyricLines(String(yoloMusicProvidedLyrics || '').trim())
          const plan = {
            audioAssetId: yoloMusicAudioAsset.id,
            audioAssetName: yoloMusicAudioAsset.name || '',
            language: String(detail.language || yoloMusicAsrLanguage),
            alignProvidedLyrics: Boolean(yoloMusicAlignProvidedLyrics && providedLyricsLines.length > 0),
            replaceExisting: detail.replaceExisting === true,
            existingOutput: Boolean(String(yoloMusicLyrics || '').trim()),
          }
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              plan,
              message: 'Previewed Music Video transcription. No GPU job was started.',
            })
            return
          }
          if (detail.language) setYoloMusicAsrLanguage(String(detail.language))
          const result = await handleYoloMusicTranscribeSrt({
            language: detail.language,
            replaceExisting: detail.replaceExisting === true,
            interactive: false,
          })
          respond({
            success: true,
            previewOnly: false,
            operation,
            plan,
            result,
            message: `Created ${result.cueCount} timed Music Video lyric cue${result.cueCount === 1 ? '' : 's'}.`,
          })
          return
        }
        if (operation === 'assemble-timeline') {
          const previewOnly = detail.previewOnly !== false
          const planReport = buildMcpMusicVideoPlanReport()
          const timelineState = useTimelineStore.getState()
          const assembledClips = (timelineState.clips || []).filter((clip) => (
            clip?.metadata?.musicVideoAssembly?.mode === MUSIC_VIDEO_TIMELINE_ASSEMBLY_MODE
          ))
          const plan = {
            readyVideoCount: planReport.summary.readyVideoCount,
            missingVideoCount: planReport.summary.missingVideoCount,
            existingAssembledVideoCount: assembledClips.filter((clip) => clip?.metadata?.musicVideoAssembly?.kind === 'video').length,
            songAlreadyAssembled: assembledClips.some((clip) => clip?.metadata?.musicVideoAssembly?.kind === 'song-audio'),
            saveAfterAssembly: detail.saveAfterAssembly !== false,
          }
          if (previewOnly) {
            respond({
              success: true,
              previewOnly: true,
              operation,
              plan,
              message: 'Previewed Music Video timeline assembly. No timeline was changed.',
            })
            return
          }
          const result = await handleAssembleMusicVideoTimeline({
            timelineName: String(detail.timelineName || '').trim(),
          })
          if (!result?.ok) throw new Error(result?.message || 'Could not assemble the Music Video timeline.')
          if (detail.saveAfterAssembly !== false) await saveProject?.()
          respond({
            success: true,
            previewOnly: false,
            operation,
            plan,
            result,
            message: result.message,
          })
          return
        }
        if (operation === 'resolve-timeline-shot') {
          const sceneId = String(detail.sceneId || '').trim()
          const shotId = String(detail.shotId || '').trim()
          if (!sceneId || !shotId) throw new Error('sceneId and shotId are required.')
          const timelineState = useTimelineStore.getState()
          const matches = (timelineState.clips || []).filter((clip) => {
            const assembly = clip?.metadata?.musicVideoAssembly || {}
            return assembly.kind === 'video'
              && String(assembly.sceneId || '') === sceneId
              && String(assembly.shotId || '') === shotId
          })
          if (matches.length === 0) throw new Error(`No assembled timeline clip was found for ${sceneId} ${shotId}.`)
          if (matches.length > 1 && !detail.clipId) {
            throw new Error(`Multiple assembled clips match ${sceneId} ${shotId}. Provide clipId explicitly.`)
          }
          const clip = detail.clipId
            ? matches.find((entry) => entry.id === detail.clipId) || null
            : matches[0]
          if (!clip) throw new Error(`Timeline clip ${detail.clipId} does not match ${sceneId} ${shotId}.`)
          const variantKey = clip?.metadata?.musicVideoAssembly?.variantKey || ''
          let replacementAsset = detail.assetId ? assets.find((asset) => asset?.id === detail.assetId) || null : null
          if (detail.assetId && !replacementAsset) throw new Error(`Replacement asset ${detail.assetId} was not found.`)
          if (!replacementAsset) {
            replacementAsset = (assets || [])
              .filter((asset) => (
                asset?.type === 'video'
                && asset?.yolo?.mode === 'music'
                && asset?.yolo?.stage === 'video'
                && (
                  asset?.yolo?.variantKey === variantKey
                  || asset?.yolo?.key === variantKey
                  || (
                    String(asset?.yolo?.sceneId || '') === sceneId
                    && String(asset?.yolo?.shotId || '') === shotId
                  )
                )
              ))
              .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())[0] || null
          }
          if (!replacementAsset) throw new Error(`No generated replacement video was found for ${sceneId} ${shotId}.`)
          if (replacementAsset.type !== 'video') throw new Error('The replacement asset must be a video.')
          respond({
            success: true,
            operation,
            sceneId,
            shotId,
            clipId: clip.id,
            currentAssetId: clip.assetId || null,
            assetId: replacementAsset.id,
            assetName: replacementAsset.name || '',
            variantKey,
            message: `Resolved the assembled timeline clip and replacement video for ${sceneId} ${shotId}.`,
          })
          return
        }
        if (operation === 'get-plan') {
          const plan = buildMcpMusicVideoPlanReport()
          respond({
            success: true,
            operation,
            plan,
            message: `Read ${plan.summary.shotCount} planned Music Video shot${plan.summary.shotCount === 1 ? '' : 's'}.`,
          })
          return
        }
        const report = buildMcpMusicVideoVideoReport(detail.sceneId, detail.shotId)
        const previewOnly = operation !== 'regenerate-video' || detail.previewOnly !== false
        if (previewOnly) {
          respond({
            success: true,
            previewOnly: operation === 'regenerate-video',
            operation,
            report,
            message: operation === 'regenerate-video'
              ? `Previewed the Step 5 video regeneration for ${report.sceneId} ${report.shotId}. Nothing was queued.`
              : `Inspected the Step 5 video for ${report.sceneId} ${report.shotId}.`,
          })
          return
        }
        if (!report.canRegenerate) {
          respond({
            success: false,
            error: report.blockedReasons.join(' ') || 'This Step 5 video cannot be regenerated right now.',
            report,
          })
          return
        }
        const queuedCount = await handleQueueYoloShotVideo(report.sceneId, report.shotId, {
          targetWorkflowIds: report.selectedWorkflowIds,
        })
        if (!Number.isFinite(Number(queuedCount)) || Number(queuedCount) <= 0) {
          respond({
            success: false,
            error: 'Velorn did not queue a Step 5 video job. Inspect the shot again for its current state.',
            report,
          })
          return
        }
        respond({
          success: true,
          previewOnly: false,
          operation,
          queuedCount: Number(queuedCount),
          report,
          message: `Queued ${queuedCount} Step 5 video regeneration job${Number(queuedCount) === 1 ? '' : 's'} for ${report.sceneId} ${report.shotId}.`,
        })
      } catch (error) {
        respond({
          success: false,
          error: error instanceof Error ? error.message : String(error || 'Could not process the Music Video workflow request.'),
        })
      }
    }
    window.addEventListener(eventName, handler)
    return () => window.removeEventListener(eventName, handler)
  }, [
    assets,
    buildMcpMusicVideoKeyframeReport,
    buildMcpMusicVideoPlanReport,
    buildMcpMusicVideoSessionReport,
    buildMcpMusicVideoVideoReport,
    buildYoloMusicPlan,
    handleAssembleMusicVideoTimeline,
    handleQueueYoloShotStoryboards,
    handleQueueYoloShotVideo,
    handleQueueYoloVideos,
    handleReplaceYoloMusicKeyframe,
    handleReplaceYoloMusicVideo,
    handleYoloMusicTranscribeSrt,
    imageResolution,
    isConnected,
    isYoloMusicMode,
    queuePeopleWizardJob,
    resolution,
    resolveMcpMusicVideoShotTargets,
    saveProject,
    updateYoloShot,
    yoloActivePlan,
    yoloMusicActiveScriptId,
    yoloMusicAgentSession,
    yoloMusicAlignProvidedLyrics,
    yoloMusicAltScripts,
    yoloMusicAsrLanguage,
    yoloMusicAudioAsset,
    yoloMusicAudioKind,
    yoloMusicCast,
    yoloMusicConcept,
    yoloMusicKeyframeWorkflowId,
    yoloMusicLyrics,
    yoloMusicPlan,
    yoloMusicProvidedLyrics,
    yoloMusicResolvedCast,
    yoloMusicResolvedPlaces,
    yoloMusicScript,
    yoloMusicSongDurationSeconds,
    yoloMusicStyleNotes,
    yoloMusicTargetDuration,
    yoloMusicVideoWorkflowId,
    yoloSelectedVideoWorkflowIds,
    yoloStoryboardWorkflowId,
    yoloVideoFps,
  ])

  const handleQueueYoloShotVideos = useCallback(async (targets = [], options = {}) => {
    const {
      planOverride = null,
      skipStaleCheck = false,
      targetWorkflowIds = null,
      resolutionOverride = null,
    } = options || {}
    const targetKeys = new Set(
      (Array.isArray(targets) ? targets : [])
        .map((target) => `${target?.sceneId || ''}|${target?.shotId || ''}`)
        .filter((key) => key !== '|')
    )
    if (targetKeys.size === 0) {
      setFormError('Select at least one shot before creating videos.')
      return 0
    }
    if (!isConnected) return 0
    if (yoloActivePlanIsStale && !skipStaleCheck) {
      setFormError(isYoloMusicMode
        ? 'The director script changed. Press Use the changes in the Director Script step before making shot videos.'
        : 'Director plan is out of date. Click Build Plan again before creating shot videos.')
      setDirectorSubTab('plan-script')
      return 0
    }
    const targetsWorkflowIds = Array.from(new Set(
      (Array.isArray(targetWorkflowIds) && targetWorkflowIds.length > 0
        ? targetWorkflowIds
        : yoloSelectedVideoWorkflowIds)
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    ))
    if (targetsWorkflowIds.length === 0) {
      setFormError('Choose a video workflow before creating shot videos.')
      return 0
    }
    const usesCustomMusicVideoWorkflow = isYoloMusicMode && targetsWorkflowIds.includes(CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (usesCustomMusicVideoWorkflow && !yoloMusicCustomVideoValidation.ok) {
      setFormError(yoloMusicCustomVideoValidation.message || 'Load and validate a custom video workflow before queueing.')
      return 0
    }
    const dependencyTargets = targetsWorkflowIds.filter((id) => id !== CUSTOM_MUSIC_VIDEO_WORKFLOW_ID)
    if (dependencyTargets.length > 0) {
      const depsOk = await validateDependenciesForQueue(
        dependencyTargets,
        `video re-render for ${targetKeys.size} selected shots`
      )
      if (!depsOk) return 0
    }

    const planToUse = Array.isArray(planOverride) && planOverride.length > 0
      ? planOverride
      : (yoloActivePlan.length > 0 ? yoloActivePlan : buildActiveYoloPlan())
    if (!planToUse) return 0

    const variants = flattenYoloPlanVariants(planToUse)
      .filter((variant) => targetKeys.has(`${variant.sceneId || ''}|${variant.shotId || ''}`))
    if (variants.length === 0) {
      setFormError('No video variants found for the selected shots.')
      return 0
    }

    let totalQueued = 0
    for (const targetWorkflowId of targetsWorkflowIds) {
      totalQueued += await queueYoloVideoVariants(variants, {
        workflowId: targetWorkflowId,
        allowExistingDoneKeys: true,
        skipConfirm: true,
        suppressEmptyError: targetsWorkflowIds.length > 1,
        resolutionOverride,
        sourceLabel: `Queued video re-render for ${targetKeys.size} selected shots (${getWorkflowDisplayLabel(targetWorkflowId)})`,
      })
    }
    if (totalQueued === 0) {
      setFormError('No video jobs queued for the selected shots. Check if target workflows are already running.')
    }
    return totalQueued
  }, [
    buildActiveYoloPlan,
    isConnected,
    isYoloMusicMode,
    queueYoloVideoVariants,
    yoloActivePlanIsStale,
    validateDependenciesForQueue,
    yoloActivePlan,
    yoloMusicCustomVideoValidation,
    yoloSelectedVideoWorkflowIds,
  ])

  const handleGenerate = () => {
    if (!isConnected && !allowQueueWhileWaiting) {
      return {
        success: false,
        message: 'ComfyUI is not connected yet. Start ComfyUI, then queue generation.',
      }
    }
    if (generationMode === 'single' && supportsExplicitGenerationDuration(workflowId)) {
      try {
        buildStagedGenerationSettings({ workflowId, durationSeconds: duration, fps, resolution })
        if (conditioningAudio?.source === 'explicit_audio_asset_range' && !conditioningAudio.rangeWithinKnownSource) {
          throw new Error('The conditioning-audio range exceeds its known source duration. Review the audio range before queueing.')
        }
      } catch (error) {
        setFormError(error.message)
        return { success: false, message: error.message }
      }
    }
    if (!isConnected && launcherCanAutoStart) {
      void startComfyLauncher()
    }
    if (generationMode === 'yolo') {
      void handleQueueYoloStoryboards()
      return {
        success: true,
        queued: null,
        message: 'Queued the current Create workflow action.',
      }
    }
    if (selectedWorkflowManifest && !selectedWorkflowManifest.runnable) {
      const message = 'This workflow is in the catalog as a preview. Add its workflow graph and bindings before queueing it.'
      setFormError(message)
      return { success: false, message }
    }
    if (dependencyCheckInProgress) {
      const message = 'Checking workflow dependencies. Please wait a moment and try again.'
      setFormError(message)
      return { success: false, message }
    }
    if (hasBlockingDependencies) {
      const message = 'Missing required workflow dependencies. Install the missing items listed below and re-check.'
      setFormError(message)
      return { success: false, message }
    }
    if (workflowId === 'music-gen-yue2' && !currentProjectHandle) {
      const message = 'Create or open a project before generating YuE2 music so the audio can be saved with it.'
      setFormError(message)
      return { success: false, message }
    }
    if (workflowId === 'music-gen-yue2' && !String(musicTags || '').trim()) {
      const message = 'Describe the music style, mood, or instruments first.'
      setFormError(message)
      return { success: false, message }
    }
    // Video i2v workflows and image workflows that take an input image (e.g.
    // image-edit) can both consume the staged timeline frame.
    const canUseTimelineFrame = isSingleVideoWorkflowId(workflowId)
      || (category === 'image' && Boolean(selectedWorkflowManifest?.needsImage ?? currentWorkflow?.needsImage))
    const usingTimelineFrame = !!frameForAI?.file && canUseTimelineFrame
    const requiresPrimaryAsset = Boolean(primaryAssetSlot) || (currentWorkflow?.needsImage && assetInputSlots.length === 0)
    if (requiresPrimaryAsset && !selectedAsset && !usingTimelineFrame) {
      const primaryLabel = primaryAssetSlot?.label || 'input asset'
      const message = `Please select ${String(primaryLabel).toLowerCase()}${canUseTimelineFrame ? ' or use a timeline frame' : ''} first`
      setFormError(message)
      return { success: false, message }
    }
    if (selectedWorkflowManifest?.requiresAudio && !selectedAudioAsset) {
      const message = 'Please select conditioning audio for this workflow first'
      setFormError(message)
      return { success: false, message }
    }
    const missingRequiredAssetField = (selectedWorkflowManifest?.fields || []).find((field) => (
      field?.type === 'assetSelect' &&
      field.required &&
      field.id !== 'audioAsset' &&
      !selectedAssetFields[field.id]
    ))
    if (missingRequiredAssetField) {
      const message = `Please select ${String(missingRequiredAssetField.label || missingRequiredAssetField.id).toLowerCase()} for this workflow first`
      setFormError(message)
      return { success: false, message }
    }
    if (workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID && !customGenerateImageValidation.ok) {
      const message = customGenerateImageValidation.message || 'Load and validate a custom image workflow before queueing.'
      setFormError(message)
      return { success: false, message }
    }
    if (workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID && !customGenerateVideoValidation.ok) {
      const message = customGenerateVideoValidation.message || 'Load and validate a custom video workflow before queueing.'
      setFormError(message)
      return { success: false, message }
    }

    setFormError(null)

    const customGenerateWorkflow = workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
      ? customGenerateImageWorkflow
      : workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID
        ? customGenerateVideoWorkflow
        : null
    const job = createQueuedJob({
      inputAssetId: usingTimelineFrame ? null : (selectedAsset?.id || null),
      inputAssetName: usingTimelineFrame ? 'Timeline frame' : (selectedAsset?.name || ''),
      audioAssetId: selectedWorkflowManifest?.requiresAudio ? (selectedAudioAsset?.id || null) : null,
      audioAssetName: selectedWorkflowManifest?.requiresAudio ? (selectedAudioAsset?.name || '') : '',
      inputFromTimelineFrame: usingTimelineFrame,
      referenceAssetId1: workflowId === 'image-edit' ? referenceAssetId1 : null,
      referenceAssetId2: workflowId === 'image-edit' ? referenceAssetId2 : null,
      customWorkflow: customGenerateWorkflow
        ? {
          name: customGenerateWorkflow.name || 'Custom workflow',
          jsonText: customGenerateWorkflow.jsonText || '',
        }
        : undefined,
    })

    enqueueJob(job)
    return {
      success: true,
      queued: 1,
      message: `Queued ${job.workflowLabel || job.workflowId || 'generation'}.`,
      job: {
        id: job.id,
        workflowId: job.workflowId,
        workflowLabel: job.workflowLabel,
        category: job.category,
        prompt: job.prompt,
        inputFromTimelineFrame: Boolean(job.inputFromTimelineFrame),
        inputAssetId: job.inputAssetId || null,
        inputAssetName: job.inputAssetName || '',
        duration: job.duration,
        ...(job.workflowId === 'music-gen-yue2' || job.workflowId === 'music-gen' ? {
          musicLengthMode: job.musicLengthMode,
          musicDuration: job.musicDuration,
        } : {}),
        fps: job.fps,
        conditioningAudio: job.conditioningAudio || null,
        resolution: job.resolution,
        status: job.status,
      },
    }
  }

  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : null
      if (!respond) return

      const canUseTimelineFrame = isSingleVideoWorkflowId(workflowId)
        || (category === 'image' && Boolean(selectedWorkflowManifest?.needsImage ?? currentWorkflow?.needsImage))
      const usingTimelineFrame = Boolean(frameForAI?.file && canUseTimelineFrame)
      const status = {
        generationMode,
        category,
        workflowId,
        workflowLabel: selectedWorkflowManifest?.title || currentWorkflow?.label || workflowId,
        canUseTimelineFrame,
        hasTimelineFrame: Boolean(frameForAI?.file),
        usingTimelineFrame,
        isConnected,
        allowQueueWhileWaiting,
        queuedCount: queueRef.current.filter((job) => job.status === 'queued').length,
        activeCount: queueRef.current.filter((job) => ACTIVE_JOB_STATUSES.includes(job.status)).length,
        prompt: fullPrompt,
        negativePrompt,
        duration,
        fps,
        resolution: category === 'image' ? effectiveImageResolution : resolution,
        conditioningAudio,
        conditioningAudioNote: conditioningAudio
          ? 'Uses this selected audio asset. A source range is verified only when explicitly reported here; timeline audio was not automatically matched.'
          : 'No conditioning audio is selected. A timeline picture does not select a song segment.',
        requestedSettings: usingTimelineFrame ? (frameForAI?.generationSettings || null) : null,
        ...(workflowId === 'music-gen-yue2' || workflowId === 'music-gen' ? {
          musicLengthMode: selectedMusicLength.lengthMode,
          musicDuration: selectedMusicLength.durationSeconds,
        } : {}),
      }
      const blockers = []
      if (frameForAI !== useFrameForAIStore.getState().frame) blockers.push('The staged frame is still updating. Inspect the prepared generation again after Generate restores it.')
      if (generationMode !== 'single') blockers.push('Prepared generation supports single Generate mode only.')
      if (!isConnected && !allowQueueWhileWaiting) blockers.push('ComfyUI is not connected and cannot currently accept this generation.')
      if (selectedWorkflowManifest?.runnable === false) blockers.push('This workflow is a catalog preview, not a runnable workflow.')
      if (dependencyCheckInProgress) blockers.push('Workflow dependencies are still being checked.')
      if (hasBlockingDependencies) blockers.push('Required workflow dependencies are missing.')
      if ((primaryAssetSlot || (currentWorkflow?.needsImage && assetInputSlots.length === 0)) && !selectedAsset && !usingTimelineFrame) blockers.push('Select the required input asset before queueing.')
      if ((selectedWorkflowManifest?.fields || []).some(field => field?.type === 'assetSelect' && field.required && field.id !== 'audioAsset' && !selectedAssetFields[field.id])) blockers.push('Select all required workflow assets before queueing.')
      if (workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID && !customGenerateImageValidation.ok) blockers.push('Load and validate the custom image workflow first.')
      if (workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID && !customGenerateVideoValidation.ok) blockers.push('Load and validate the custom video workflow first.')
      if (detail.requireTimelineFrame !== false && !usingTimelineFrame) blockers.push('No usable timeline frame is staged. Prepare a frame first, or explicitly use requireTimelineFrame=false.')
      if (selectedWorkflowManifest?.requiresAudio && !conditioningAudio) blockers.push('Select conditioning audio explicitly; staging a picture does not choose the matching song segment.')
      if (conditioningAudio?.source === 'explicit_audio_asset_range' && !conditioningAudio.rangeWithinKnownSource) blockers.push('The explicit conditioning-audio range exceeds the known source duration.')
      const mismatches = usingTimelineFrame ? getStagedGenerationMismatches(frameForAI, status) : []
      if (mismatches.length) blockers.push(`The staged request differs from Generate in ${mismatches.join(', ')}. Stage the intended settings again; nothing will be queued.`)
      try {
        if (category === 'video' && supportsExplicitGenerationDuration(workflowId)) buildStagedGenerationSettings({ workflowId, durationSeconds: duration, fps, resolution })
      } catch (error) { blockers.push(error.message) }
      status.queueable = blockers.length === 0
      status.blockers = blockers
      if (blockers.length) {
        respond({ success: false, previewOnly: detail.previewOnly !== false, error: blockers.join(' '), status })
        return
      }

      const context = captureMcpContext()
      const reviewSnapshot = {
        generationMode, category, workflowId, prompt: fullPrompt, negativePrompt, seed, duration, fps,
        resolution: status.resolution, conditioningAudio, requireTimelineFrame: detail.requireTimelineFrame !== false,
        frameIdentity: usingTimelineFrame ? getPreparedFrameIdentity(frameForAI) : null,
        inputIdentity: usingTimelineFrame ? null : getPreparedFrameIdentity(selectedAsset),
        audioIdentity: getPreparedFrameIdentity(selectedAudioAsset),
        selectedAssetFieldIds, referenceAssetId1, referenceAssetId2, templateParameterValues,
        interpolationMultiplier, enableFpsMultiplier, wanQualityPreset, editSteps, editCfg,
        musicTags, lyrics, musicDuration: selectedMusicLength.durationSeconds, musicLengthMode: selectedMusicLength.lengthMode, bpm, keyscale, frameTime,
        importedWorkflow: isImportedWorkflowId(workflowId) ? getImportedWorkflowEntry(workflowId) : null,
        customWorkflow: workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID ? customGenerateImageWorkflow
          : workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID ? customGenerateVideoWorkflow : null,
      }
      try {
        if (detail.previewOnly !== false) {
          const previewToken = preparedGenerationReviews.preview(reviewSnapshot, context, detail.previewToken)
          respond({ success: true, previewOnly: true, action: 'queue_prepared_generation',
            message: 'Reviewed the exact prepared settings and inputs. No generation was queued.', status,
            previewToken, expectedContext: context,
            suggestedApplyPayload: { previewOnly: false, requireTimelineFrame: detail.requireTimelineFrame !== false,
              previewToken, expectedContext: context } })
          return
        }
        if (detail.expectedContext === undefined) throw new Error('Use the exact expectedContext returned by the prepared-generation preview. Nothing was queued.')
        assertMcpContext(detail.expectedContext, 'prepared generation')
        preparedGenerationReviews.consume(detail.previewToken, reviewSnapshot, context)
      } catch (error) {
        respond({ success: false, error: error.message, status })
        return
      }

      const result = handleGenerate()
      if (!result?.success) {
        respond({
          success: false,
          error: result?.message || 'Could not queue the prepared generation.',
          status,
        })
        return
      }

      addComfyLog('status', `MCP queued prepared generation: ${result.job?.workflowLabel || result.job?.workflowId || workflowId}`)
      respond({
        success: true,
        action: 'queue_prepared_generation',
        message: result.message || 'Prepared generation queued.',
        status: {
          ...status,
          queuedCount: status.queuedCount + (Number(result.queued) || 0),
        },
        result,
      })
    }

    window.addEventListener('comfystudio-mcp-queue-prepared-generation', handler)
    return () => window.removeEventListener('comfystudio-mcp-queue-prepared-generation', handler)
  }, [
    addComfyLog,
    allowQueueWhileWaiting,
    category,
    currentWorkflow?.label,
    currentWorkflow?.needsImage,
    duration,
    effectiveImageResolution,
    fps,
    frameForAI?.file,
    fullPrompt,
    generationMode,
    handleGenerate,
    isConnected,
    negativePrompt,
    resolution,
    selectedWorkflowManifest?.title,
    selectedWorkflowManifest?.needsImage,
    selectedWorkflowManifest?.requiresAudio,
    selectedWorkflowManifest?.runnable,
    selectedWorkflowManifest?.fields,
    dependencyCheckInProgress,
    hasBlockingDependencies,
    primaryAssetSlot,
    assetInputSlots,
    selectedAssetFields,
    customGenerateImageValidation,
    customGenerateVideoValidation,
    conditioningAudio,
    selectedAsset,
    selectedAudioAsset,
    selectedAssetFieldIds,
    referenceAssetId1,
    referenceAssetId2,
    templateParameterValues,
    seed,
    interpolationMultiplier,
    enableFpsMultiplier,
    wanQualityPreset,
    editSteps,
    editCfg,
    musicTags,
    lyrics,
    musicDuration,
    selectedMusicLength.lengthMode,
    selectedMusicLength.durationSeconds,
    bpm,
    keyscale,
    frameTime,
    customGenerateImageWorkflow,
    customGenerateVideoWorkflow,
    preparedGenerationReviews,
    frameForAI,
    workflowId,
  ])

  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : null
      if (!respond) return

      const run = async () => {
        const requestedJobs = Array.isArray(detail.jobs) ? detail.jobs : []
        const workflowIds = Array.from(new Set(
          requestedJobs
            .map((job) => String(job?.workflowId || '').trim())
            .filter(Boolean)
        ))
        const frameState = useFrameForAIStore.getState().frame
        const status = {
          action: 'queue_timeline_generation_batch',
          requestedJobCount: requestedJobs.length,
          workflowIds,
          hasTimelineFrame: Boolean(frameState?.file),
          isConnected,
          allowQueueWhileWaiting,
          queuedCount: queueRef.current.filter((job) => job.status === 'queued').length,
          activeCount: queueRef.current.filter((job) => ACTIVE_JOB_STATUSES.includes(job.status)).length,
        }

        if (detail.previewOnly !== false) {
          respond({
            success: true,
            previewOnly: true,
            action: 'queue_timeline_generation_batch',
            message: `Timeline generation batch inspected. No generation was queued. Planned ${requestedJobs.length} job${requestedJobs.length === 1 ? '' : 's'}.`,
            status,
            jobs: requestedJobs,
          })
          return
        }

        if (requestedJobs.length === 0) {
          respond({ success: false, error: 'No timeline generation batch jobs were provided.', status })
          return
        }
        if (workflowIds.length === 0 || requestedJobs.some((job) => !String(job?.workflowId || '').trim())) {
          respond({ success: false, error: 'Every timeline generation batch job needs a workflowId.', status })
          return
        }
        if (requestedJobs.length > 24) {
          respond({ success: false, error: 'Timeline generation batch is too large. Queue 24 jobs or fewer at a time.', status })
          return
        }
        if (!frameState?.file) {
          respond({ success: false, error: 'No captured timeline frame is available for the batch.', status })
          return
        }
        const unsupportedWorkflow = workflowIds.find((id) => !isSingleVideoWorkflowId(id))
        if (unsupportedWorkflow) {
          respond({ success: false, error: `Workflow ${unsupportedWorkflow} cannot use a timeline frame batch.`, status })
          return
        }
        const previewWorkflow = workflowIds.find((id) => {
          const manifest = getWorkflowManifestByWorkflowId(id)
          return manifest && manifest.runnable === false
        })
        if (previewWorkflow) {
          respond({ success: false, error: `Workflow ${getWorkflowDisplayLabel(previewWorkflow) || previewWorkflow} is a catalog preview and cannot be queued yet.`, status })
          return
        }
        const connectedForQueue = await checkHttpConnection()
        status.isConnected = connectedForQueue
        if (!connectedForQueue && !allowQueueWhileWaiting) {
          respond({ success: false, error: 'ComfyUI is not connected yet. Start ComfyUI, then queue generation.', status })
          return
        }
        if (!connectedForQueue && launcherCanAutoStart) {
          void startComfyLauncher()
        }

        const depsOk = await validateDependenciesForQueue(workflowIds, 'MCP timeline generation batch')
        if (!depsOk) {
          respond({ success: false, error: 'Missing required workflow dependencies for this timeline generation batch.', status })
          return
        }

        const batchId = detail.batchId || `mcp_batch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
        const settings = detail.generationSettings || {}
        const finiteOrNull = (value) => {
          if (value === null || typeof value === 'undefined' || value === '') return null
          const parsed = Number(value)
          return Number.isFinite(parsed) ? parsed : null
        }
        const positiveOrNull = (value) => {
          const parsed = finiteOrNull(value)
          return parsed !== null && parsed > 0 ? parsed : null
        }
        const coerceResolution = (value) => {
          if (value && typeof value === 'object') {
            const width = Number(value.width)
            const height = Number(value.height)
            if (Number.isFinite(width) && Number.isFinite(height)) {
              return {
                width: Math.max(16, Math.round(width)),
                height: Math.max(16, Math.round(height)),
              }
            }
          }
          return resolution
        }
        const mergeResolutionFields = (...sources) => {
          for (const source of sources) {
            if (!source || typeof source !== 'object') continue
            const direct = coerceResolution(source.resolution || source.outputResolution || source.size)
            if (direct !== resolution) return direct
            const width = Number(source.width ?? source.outputWidth)
            const height = Number(source.height ?? source.outputHeight)
            if (Number.isFinite(width) && Number.isFinite(height)) {
              return coerceResolution({ width, height })
            }
          }
          return resolution
        }
        const createdJobs = requestedJobs.map((request, index) => {
          const wfId = String(request?.workflowId || '').trim()
          const jobDuration = positiveOrNull(request.durationSeconds ?? request.duration ?? settings.durationSeconds ?? detail.durationSeconds ?? detail.duration) ?? positiveOrNull(duration) ?? 5
          const jobFps = positiveOrNull(request.fps ?? settings.fps ?? detail.fps) ?? positiveOrNull(fps) ?? 24
          const jobSeed = finiteOrNull(request.seed) ?? Math.floor(Math.random() * 2147483647)
          const jobResolution = mergeResolutionFields(request, settings, detail)
          const jobPrompt = String(request.prompt ?? detail.prompt ?? fullPrompt ?? '').trim()
          const jobNegativePrompt = String(request.negativePrompt ?? detail.negativePrompt ?? negativePrompt ?? '').trim()
          const workflowLabel = String(request.workflowLabel || getWorkflowDisplayLabel(wfId) || wfId || 'Video').trim()
          const sourceFrameLabel = detail.source?.frame?.timecode || detail.frame?.timecode || ''

          return createQueuedJob({
            category: 'video',
            workflowId: wfId,
            workflowLabel,
            needsImage: true,
            inputAssetType: 'image',
            inputAssetId: null,
            inputAssetName: sourceFrameLabel ? `Timeline frame ${sourceFrameLabel}` : 'Timeline frame',
            inputFromTimelineFrame: true,
            audioAssetId: null,
            audioAssetName: '',
            conditioningAudio: null,
            audioStartSeconds: 0,
            assetFieldIds: {},
            referenceAssetId1: null,
            referenceAssetId2: null,
            prompt: jobPrompt,
            negativePrompt: jobNegativePrompt,
            seed: jobSeed,
            duration: jobDuration,
            fps: jobFps,
            resolution: jobResolution,
            status: 'queued',
            progress: 0,
            mcpBatch: {
              id: batchId,
              action: 'queue_timeline_generation_batch',
              index: index + 1,
              total: requestedJobs.length,
              workflowVariation: Number(request.variation) || null,
              workflowVariationCount: Number(request.variationCount) || null,
              sourceFrame: detail.frame || detail.source?.frame || null,
            },
          })
        })

        setFormError(null)
        setGenerationQueue((prev) => [...prev, ...createdJobs])
        addComfyLog('status', `MCP queued ${createdJobs.length} timeline generation variation${createdJobs.length === 1 ? '' : 's'} from one frame.`)

        respond({
          success: true,
          previewOnly: false,
          action: 'queue_timeline_generation_batch',
          message: `Queued ${createdJobs.length} timeline generation variation${createdJobs.length === 1 ? '' : 's'}.`,
          status: {
            ...status,
            queuedCount: status.queuedCount + createdJobs.length,
          },
          jobs: createdJobs.map((job) => ({
            id: job.id,
            workflowId: job.workflowId,
            workflowLabel: job.workflowLabel,
            prompt: job.prompt,
            seed: job.seed,
            duration: job.duration,
            fps: job.fps,
            resolution: job.resolution,
            inputFromTimelineFrame: Boolean(job.inputFromTimelineFrame),
            status: job.status,
          })),
        })
      }

      void run().catch((error) => {
        respond({
          success: false,
          error: error instanceof Error ? error.message : String(error || 'Could not queue timeline generation batch.'),
        })
      })
    }

    window.addEventListener('comfystudio-mcp-queue-timeline-generation-batch', handler)
    return () => window.removeEventListener('comfystudio-mcp-queue-timeline-generation-batch', handler)
  }, [
    addComfyLog,
    allowQueueWhileWaiting,
    checkHttpConnection,
    createQueuedJob,
    duration,
    fps,
    fullPrompt,
    isConnected,
    launcherCanAutoStart,
    negativePrompt,
    resolution,
    startComfyLauncher,
    validateDependenciesForQueue,
  ])

  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : null
      if (!respond) return

      const run = async () => {
        const finiteOrNull = (value) => {
          if (value === null || typeof value === 'undefined' || value === '') return null
          const parsed = Number(value)
          return Number.isFinite(parsed) ? parsed : null
        }
        const positiveOrNull = (value) => {
          const parsed = finiteOrNull(value)
          return parsed !== null && parsed > 0 ? parsed : null
        }
        const coerceResolution = (value, fallback = resolution) => {
          if (value && typeof value === 'object') {
            const width = Number(value.width)
            const height = Number(value.height)
            if (Number.isFinite(width) && Number.isFinite(height)) {
              return {
                width: Math.max(16, Math.round(width)),
                height: Math.max(16, Math.round(height)),
              }
            }
          }
          return fallback
        }
        const gcdInteger = (a, b) => {
          let x = Math.abs(Math.round(Number(a) || 0))
          let y = Math.abs(Math.round(Number(b) || 0))
          while (y) {
            const next = x % y
            x = y
            y = next
          }
          return x || 1
        }
        const aspectParametersFromResolution = (value) => {
          const width = Number(value?.width)
          const height = Number(value?.height)
          if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
          const divisor = gcdInteger(width, height)
          return {
            width: Math.max(1, Math.round(width / divisor)),
            height: Math.max(1, Math.round(height / divisor)),
          }
        }
        const mergeTemplateParameters = (settings, detail, requestedResolution, importedEntry) => {
          const explicit = {
            ...(settings?.templateParameters && typeof settings.templateParameters === 'object' ? settings.templateParameters : {}),
            ...(settings?.parameters && typeof settings.parameters === 'object' ? settings.parameters : {}),
            ...(detail?.templateParameters && typeof detail.templateParameters === 'object' ? detail.templateParameters : {}),
            ...(detail?.parameters && typeof detail.parameters === 'object' ? detail.parameters : {}),
          }
          const next = { ...explicit }
          if (importedEntry?.source?.format === 'api') {
            const allowed = new Set((importedEntry.bindings?.parameters || []).map(binding => binding.fieldId))
            const unsupported = Object.keys(next).filter(key => !allowed.has(key))
            if (unsupported.length) throw new Error(`Use exact inspected API workflow parameter field IDs: ${unsupported.join(', ')}.`)
            return next
          }
          const aspect = aspectParametersFromResolution(requestedResolution)
          if (aspect) {
            if (typeof next.target_aspect_w === 'undefined') next.target_aspect_w = aspect.width
            if (typeof next.target_aspect_h === 'undefined') next.target_aspect_h = aspect.height
            if (typeof next.width === 'undefined') next.width = Math.round(Number(requestedResolution.width))
            if (typeof next.height === 'undefined') next.height = Math.round(Number(requestedResolution.height))
          }
          return next
        }

        const templateInput = detail.template && typeof detail.template === 'object' ? detail.template : null
        const templateQuery = String(
          detail.templateName
            || detail.templateId
            || detail.templateTitle
            || detail.templateQuery
            || detail.query
            || templateInput?.name
            || templateInput?.title
            || detail.template
            || ''
        ).trim()
        const sourceAssetId = String(
          detail.inputAssetId
            || detail.assetId
            || detail.sourceAssetId
            || detail.sourceClip?.asset?.id
            || detail.source?.sourceClip?.asset?.id
            || ''
        ).trim()
        const sourceAsset = assets.find((asset) => asset?.id === sourceAssetId) || null
        const status = {
          action: 'queue_timeline_template_generation',
          templateQuery,
          sourceAssetId: sourceAssetId || null,
          sourceAssetType: sourceAsset?.type || null,
          isConnected,
          allowQueueWhileWaiting,
          queuedCount: queueRef.current.filter((job) => job.status === 'queued').length,
          activeCount: queueRef.current.filter((job) => ACTIVE_JOB_STATUSES.includes(job.status)).length,
        }

        // Imported workflows (import_comfyui_workflow) skip the catalog: the
        // registry entry is the source of truth.
        const importedWorkflowIdArg = String(detail.importedWorkflowId || '').trim()
        const requestedImportedEntry = importedWorkflowIdArg ? getImportedWorkflowEntry(importedWorkflowIdArg) : null
        if (importedWorkflowIdArg && !requestedImportedEntry) {
          respond({
            success: false,
            error: `Imported workflow "${importedWorkflowIdArg}" was not found — import it first with import_comfyui_workflow.`,
            status,
          })
          return
        }

        if (!importedWorkflowIdArg && !templateQuery && !templateInput?.workflowUrl) {
          respond({ success: false, error: 'A ComfyUI template name or query is required.', status })
          return
        }
        if (!sourceAsset) {
          respond({ success: false, error: 'The source timeline asset could not be found.', status })
          return
        }
        if (!['video', 'image'].includes(sourceAsset.type)) {
          respond({ success: false, error: 'Template timeline generation needs a video or image source asset.', status })
          return
        }

        let template = null
        if (requestedImportedEntry) {
          template = requestedImportedEntry.template || {
            name: requestedImportedEntry.templateName,
            title: requestedImportedEntry.manifest?.title || requestedImportedEntry.templateName,
          }
        } else {
          let catalog = null
          let catalogError = ''
          try {
            catalog = await fetchComfyTemplateCatalog({ forceRefresh: detail.forceRefreshTemplates === true })
          } catch (error) {
            catalogError = error instanceof Error ? error.message : String(error || 'Could not fetch template catalog.')
          }
          const catalogTemplate = catalog ? resolveComfyTemplateFromCatalog(catalog.templates || [], templateQuery) : null
          template = catalogTemplate || (templateInput?.workflowUrl ? templateInput : null)
          if (!template) {
            respond({
              success: false,
              error: catalogError
                ? `No ComfyUI template matched "${templateQuery}" and the catalog could not be refreshed: ${catalogError}`
                : `No ComfyUI template matched "${templateQuery}".`,
              status: {
                ...status,
                catalogTemplateCount: (catalog?.templates || []).length,
              },
            })
            return
          }
        }

        const importedWorkflowId = requestedImportedEntry?.workflowId || `${IMPORTED_WORKFLOW_ID_PREFIX}${template.name}`
        let importedEntry = getImportedWorkflowEntry(importedWorkflowId)
        let manifest = importedEntry?.manifest || null
        const settings = detail.generationSettings || {}
        const prompt = String(detail.prompt ?? settings.prompt ?? fullPrompt ?? '').trim()
        const negativePromptText = String(detail.negativePrompt ?? settings.negativePrompt ?? negativePrompt ?? '').trim()
        const sourceDuration = positiveOrNull(detail.sourceClip?.duration ?? detail.source?.sourceClip?.duration ?? sourceAsset.duration)
        const requestedDuration = positiveOrNull(settings.durationSeconds ?? detail.durationSeconds ?? detail.duration) ?? sourceDuration ?? positiveOrNull(duration) ?? 5
        const requestedFps = positiveOrNull(settings.fps ?? detail.fps) ?? positiveOrNull(fps) ?? 24
        const requestedResolution = coerceResolution(
          settings.resolution || detail.resolution || detail.outputResolution || detail.size,
          resolution
        )
        const seedValue = finiteOrNull(detail.seed ?? settings.seed) ?? Math.floor(Math.random() * 2147483647)
        const requestedTemplateParameters = mergeTemplateParameters(settings, detail, requestedResolution, importedEntry)
        const hasRequestedTemplateParameters = Object.keys(requestedTemplateParameters).length > 0
        const requiredAssetFieldIds = detail.assetFieldIds && typeof detail.assetFieldIds === 'object'
          ? detail.assetFieldIds
          : {}
        const importedParameterBindings = Array.isArray(importedEntry?.bindings?.parameters)
          ? importedEntry.bindings.parameters
          : []
        const needsParameterBindings = hasRequestedTemplateParameters
          && importedEntry
          && importedParameterBindings.length === 0

        const previewPlan = {
          template: {
            name: template.name,
            title: template.title,
            categoryLabel: template.categoryLabel,
            models: template.models || [],
            tags: template.tags || [],
            workflowUrl: template.workflowUrl,
            sourceUrl: template.sourceUrl,
          },
          imported: Boolean(importedEntry && !importedEntry.conversionIncomplete),
          importedWorkflowId,
          sourceAsset: {
            id: sourceAsset.id,
            name: sourceAsset.name,
            type: sourceAsset.type,
            width: sourceAsset.width || null,
            height: sourceAsset.height || null,
            duration: sourceAsset.duration || null,
          },
          prompt,
          negativePrompt: negativePromptText,
          seed: seedValue,
          durationSeconds: requestedDuration,
          fps: requestedFps,
          resolution: requestedResolution,
          templateParameters: requestedTemplateParameters,
          willRefreshParameterBindings: Boolean(needsParameterBindings),
          manifest: importedEntry ? {
            runnable: importedEntry.manifest?.runnable !== false && !importedEntry.conversionIncomplete,
            outputType: importedEntry.manifest?.outputType || null,
            inputAssetType: importedEntry.manifest?.inputAssetType || null,
            needsImage: Boolean(importedEntry.manifest?.needsImage),
            requiredAssetFields: (importedEntry.manifest?.fields || [])
              .filter((field) => field?.type === 'assetSelect' && field.required)
              .map((field) => ({ id: field.id, label: field.label, assetType: field.assetType || null })),
            parameters: (importedEntry.bindings?.parameters || []).map((param) => param.fieldId || param.label || param.inputKey),
          } : null,
        }

        const describeApiParameterSemantics = () => {
          if (importedEntry?.source?.format !== 'api') return null
          const parameters = importedEntry.bindings?.parameters || []
          // Probe the actual binder, not a guessed duration/size mapping. API
          // graph primitives may feed arbitrary math, crops or multiple outputs.
          const probe = {}
          for (const binding of parameters) {
            probe[binding.nodeId] ||= { inputs: {} }
            probe[binding.nodeId].inputs[binding.inputKey] = null
          }
          const bound = applyImportedWorkflowBindings(probe, { parameters }, { templateParameters: requestedTemplateParameters })
          const applied = parameters.filter(binding => Object.prototype.hasOwnProperty.call(requestedTemplateParameters, binding.fieldId)
            && bound[binding.nodeId]?.inputs?.[binding.inputKey] !== null)
          const defaults = parameters.filter(binding => !applied.includes(binding))
          const describe = (binding, value) => ({ fieldId: String(binding.fieldId).slice(0, 256),
            nodeId: String(binding.nodeId).slice(0, 128), inputKey: String(binding.inputKey).slice(0, 128),
            value: typeof value === 'number' || typeof value === 'boolean' ? value : null })
          return {
            mode: 'exact-api-bindings-only', genericControlsAffectGraph: false,
            requestedMetadata: { durationSeconds: requestedDuration, fps: requestedFps, resolution: requestedResolution },
            effectiveOutput: { verified: false, durationSeconds: null, fps: null, resolution: null },
            exactAppliedBindings: applied.slice(0, 64).map(binding => describe(binding, bound[binding.nodeId].inputs[binding.inputKey])),
            retainedDefaults: { count: defaults.length, bindings: defaults.slice(0, 64).map(binding => describe(binding, binding.defaultValue)) },
            appliedBindingCount: applied.length, truncated: applied.length > 64 || defaults.length > 64,
            warnings: ['Managed API duration, FPS and resolution are requested metadata only; they do not configure graph inputs. Inspect this workflow with includeGraph:true and set exact templateParameters field IDs. Only the listed input bindings are applied; untouched graph defaults remain. Actual output duration, FPS and resolution are unverified until the generated media is inspected.'],
          }
        }
        let apiParameterSemantics = describeApiParameterSemantics()
        const reportApiParameterSemantics = () => {
          if (!apiParameterSemantics) return
          Object.assign(previewPlan, { durationSeconds: null, fps: null, resolution: null,
            requestedMetadata: apiParameterSemantics.requestedMetadata, apiParameterSemantics,
            warnings: apiParameterSemantics.warnings })
        }
        reportApiParameterSemantics()

        // For an existing import, inspect prerequisites before re-importing,
        // starting ComfyUI or creating a queue job. Only this local control
        // flow may attest that a dependency refusal had no setup side effects.
        let templateSetupChanged = false
        const dependencyFailure = (check) => ({
          success: false, action: 'queue_timeline_template_generation',
          code: 'WORKFLOW_DEPENDENCIES_MISSING', generationSubmitted: false,
          outcome: templateSetupChanged ? 'setup-changed' : 'not-started',
          workflowId: importedEntry.workflowId,
          error: 'Missing required workflow dependencies for this template generation.',
          dependencyCheck: buildWorkflowDependencyReport(check), status, plan: previewPlan,
        })
        const initialDependencyCheck = importedEntry ? await checkWorkflowDependencies(importedEntry.workflowId) : null
        previewPlan.dependencyCheck = buildWorkflowDependencyReport(initialDependencyCheck)
        previewPlan.readiness = initialDependencyCheck?.status || 'unchecked-needs-import'

        if (detail.previewOnly !== false) {
          respond({
            success: true,
            previewOnly: true,
            action: 'queue_timeline_template_generation',
            message: importedEntry?.conversionIncomplete
              ? 'Template generation inspected. The template is imported but not runnable yet; applying will retry the import.'
              : 'Template generation inspected. No template import and no generation was queued.',
            status,
            plan: previewPlan,
          })
          return
        }

        if (initialDependencyCheck?.hasPack && initialDependencyCheck.hasBlockingIssues) {
          respond(dependencyFailure(initialDependencyCheck))
          return
        }

        if (!importedEntry || importedEntry.conversionIncomplete || importedEntry.manifest?.runnable === false || needsParameterBindings) {
          if (!isConnected) {
            if (launcherCanAutoStart) void startComfyLauncher()
            respond({
              success: false,
              error: 'This template needs to be imported before it can be queued, and ComfyUI is not connected. Start ComfyUI, then try again.',
              status,
              plan: previewPlan,
            })
            return
          }
          // Existing entries re-import from their persisted ui-workflow.json
          // (works for MCP/tab imports with no refetchable workflowUrl); only
          // a never-imported catalog template goes through the URL path.
          const importProgress = (_step, message) => {
            if (message) addComfyLog('status', `MCP template import: ${message}`)
          }
          templateSetupChanged = true
          const importResult = importedEntry
            ? await reimportImportedWorkflow(importedEntry.workflowId, { onProgress: importProgress })
            : await importComfyTemplate(template, { onProgress: importProgress })
          importedEntry = importResult?.entry || null
          manifest = importedEntry?.manifest || null
          apiParameterSemantics = describeApiParameterSemantics()
          reportApiParameterSemantics()
        }

        if (!importedEntry || !manifest) {
          respond({ success: false, error: 'The ComfyUI template could not be imported.', status, plan: previewPlan })
          return
        }
        if (manifest.runnable === false || importedEntry.conversionIncomplete) {
          respond({ success: false, error: 'The imported template is not runnable yet. Install its missing nodes/models, then re-import it.', status, plan: previewPlan })
          return
        }

        const primaryAssetType = manifest.inputAssetType || (sourceAsset.type === 'video' ? 'video' : 'image')
        if (primaryAssetType === 'video' && sourceAsset.type !== 'video') {
          respond({ success: false, error: `Template ${manifest.title || template.title} needs an input video, but the source asset is ${sourceAsset.type}.`, status, plan: previewPlan })
          return
        }
        if (primaryAssetType === 'image' && !['image', 'video'].includes(sourceAsset.type)) {
          respond({ success: false, error: `Template ${manifest.title || template.title} needs an input image or video frame.`, status, plan: previewPlan })
          return
        }

        const requiredAssetFields = (manifest.fields || [])
          .filter((field) => field?.type === 'assetSelect' && field.required)
        const normalizedAssetFieldIds = {}
        for (const field of requiredAssetFields) {
          const assetId = String(requiredAssetFieldIds[field.id] || '').trim()
          if (!assetId) {
            respond({ success: false, error: `Template ${manifest.title || template.title} needs required asset field "${field.label || field.id}".`, status, plan: previewPlan })
            return
          }
          const fieldAsset = assets.find((asset) => asset?.id === assetId)
          if (!fieldAsset) {
            respond({ success: false, error: `Asset for required field "${field.label || field.id}" was not found.`, status, plan: previewPlan })
            return
          }
          if (field.assetType && fieldAsset.type !== field.assetType) {
            respond({ success: false, error: `Field "${field.label || field.id}" needs a ${field.assetType} asset, but got ${fieldAsset.type}.`, status, plan: previewPlan })
            return
          }
          normalizedAssetFieldIds[field.id] = assetId
        }

        const connectedForQueue = await checkHttpConnection()
        status.isConnected = connectedForQueue
        if (!connectedForQueue && !allowQueueWhileWaiting) {
          respond({ success: false, error: 'ComfyUI is not connected yet. Start ComfyUI, then queue generation.', status, plan: previewPlan })
          return
        }
        // Recheck even after a successful preview/import: model availability
        // may change before apply. An import attempt is a setup mutation, so
        // a later refusal must never claim the stronger "not-started" outcome.
        const finalDependencyCheck = await checkWorkflowDependencies(importedEntry.workflowId)
        previewPlan.dependencyCheck = buildWorkflowDependencyReport(finalDependencyCheck)
        previewPlan.readiness = finalDependencyCheck?.status || 'unknown'
        if (finalDependencyCheck?.hasPack && finalDependencyCheck.hasBlockingIssues) {
          respond(dependencyFailure(finalDependencyCheck))
          return
        }
        if (!connectedForQueue && launcherCanAutoStart) void startComfyLauncher()

        const outputType = String(manifest.outputType || 'video').toLowerCase()
        const jobCategory = outputType === 'image' ? 'image' : outputType === 'audio' ? 'audio' : 'video'
        const job = createQueuedJob({
          category: jobCategory,
          workflowId: importedEntry.workflowId,
          workflowLabel: manifest.title || template.title || importedEntry.workflowId,
          needsImage: Boolean(manifest.needsImage || manifest.inputAssetType),
          inputAssetType: primaryAssetType,
          inputAssetId: sourceAsset.id,
          inputAssetName: sourceAsset.name || '',
          inputFromTimelineFrame: false,
          audioAssetId: null,
          audioAssetName: '',
          assetFieldIds: normalizedAssetFieldIds,
          referenceAssetId1: null,
          referenceAssetId2: null,
          prompt,
          negativePrompt: negativePromptText,
          seed: seedValue,
          duration: requestedDuration,
          fps: requestedFps,
          resolution: requestedResolution,
          templateParameters: requestedTemplateParameters,
          ...(apiParameterSemantics ? { apiParameterSemantics } : {}),
          folderId: detail.folderId || detail.outputFolderId || null,
          status: 'queued',
          progress: 0,
          mcpBatch: {
            id: detail.batchId || `mcp_template_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            action: 'queue_timeline_template_generation',
            templateName: template.name,
            sourceClipId: detail.sourceClip?.id || detail.source?.sourceClip?.id || null,
          },
        })

        setFormError(null)
        setGenerationQueue((prev) => [...prev, job])
        addComfyLog('status', `MCP queued template generation: ${job.workflowLabel}`)

        respond({
          success: true,
          previewOnly: false,
          action: 'queue_timeline_template_generation',
          message: `Queued template generation: ${job.workflowLabel}.`,
          status: {
            ...status,
            queuedCount: status.queuedCount + 1,
          },
          plan: {
            ...previewPlan,
            imported: true,
            importedWorkflowId: importedEntry.workflowId,
          },
          job: {
            id: job.id,
            workflowId: job.workflowId,
            workflowLabel: job.workflowLabel,
            category: job.category,
            inputAssetId: job.inputAssetId,
            inputAssetType: job.inputAssetType,
            prompt: job.prompt,
            seed: job.seed,
            duration: apiParameterSemantics ? null : job.duration,
            fps: apiParameterSemantics ? null : job.fps,
            resolution: apiParameterSemantics ? null : job.resolution,
            ...(apiParameterSemantics ? { requestedMetadata: apiParameterSemantics.requestedMetadata,
              apiParameterSemantics, warnings: apiParameterSemantics.warnings } : {}),
            templateParameters: job.templateParameters,
            folderId: job.folderId || null,
            status: job.status,
          },
        })
      }

      void run().catch((error) => {
        respond({
          success: false,
          error: error instanceof Error ? error.message : String(error || 'Could not queue template generation.'),
        })
      })
    }

    window.addEventListener('comfystudio-mcp-queue-template-generation', handler)
    return () => window.removeEventListener('comfystudio-mcp-queue-template-generation', handler)
  }, [
    addComfyLog,
    allowQueueWhileWaiting,
    checkHttpConnection,
    assets,
    createQueuedJob,
    duration,
    fps,
    fullPrompt,
    isConnected,
    launcherCanAutoStart,
    negativePrompt,
    resolution,
    startComfyLauncher,
    validateDependenciesForQueue,
  ])

  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : null
      if (!respond) return

      const run = async () => {
        const requestedJobs = Array.isArray(detail.jobs) ? detail.jobs : []
        const workflowIds = Array.from(new Set(
          requestedJobs
            .map((job) => String(job?.workflowId || '').trim())
            .filter(Boolean)
        ))
        const status = {
          action: 'queue_prompt_generation_batch',
          requestedJobCount: requestedJobs.length,
          workflowIds,
          isConnected,
          allowQueueWhileWaiting,
          queuedCount: queueRef.current.filter((job) => job.status === 'queued').length,
          activeCount: queueRef.current.filter((job) => ACTIVE_JOB_STATUSES.includes(job.status)).length,
        }

        if (detail.previewOnly !== false) {
          respond({
            success: true,
            previewOnly: true,
            action: 'queue_prompt_generation_batch',
            message: `Prompt generation batch inspected. No generation was queued. Planned ${requestedJobs.length} job${requestedJobs.length === 1 ? '' : 's'}.`,
            status,
            jobs: requestedJobs,
          })
          return
        }

        if (requestedJobs.length === 0) {
          respond({ success: false, error: 'No prompt generation batch jobs were provided.', status })
          return
        }
        if (requestedJobs.length > 24) {
          respond({ success: false, error: 'Prompt generation batch is too large. Queue 24 jobs or fewer at a time.', status })
          return
        }
        if (workflowIds.length === 0 || requestedJobs.some((job) => !String(job?.workflowId || '').trim())) {
          respond({ success: false, error: 'Every prompt generation batch job needs a workflowId.', status })
          return
        }
        const missingPrompt = requestedJobs.find((job) => !String(job?.prompt || '').trim())
        if (missingPrompt) {
          respond({ success: false, error: 'Every prompt generation batch job needs prompt text.', status })
          return
        }
        const myWorkflowById = new Map()
        for (const requestedWorkflowId of workflowIds) {
          const libraryId = getMcpMyWorkflowLibraryId(requestedWorkflowId)
          if (!libraryId) continue
          const request = requestedJobs.find((job) => String(job?.workflowId || '').trim() === requestedWorkflowId) || {}
          const outputType = String(request.outputType || '').trim().toLowerCase()
          if (!['image', 'video'].includes(outputType)) {
            respond({ success: false, error: `Saved workflow ${requestedWorkflowId} is missing its MCP output type. List the workflow again and retry.`, status })
            return
          }
          const fields = (Array.isArray(request.workflowAssetFields) ? request.workflowAssetFields : [])
            .filter((field) => field?.id && field?.assetType)
            .map((field) => ({
              id: String(field.id),
              type: 'assetSelect',
              label: String(field.label || field.id),
              assetType: String(field.assetType),
              required: Boolean(field.required),
            }))
          myWorkflowById.set(requestedWorkflowId, {
            workflowId: requestedWorkflowId,
            libraryId: String(request.libraryWorkflowId || libraryId).trim(),
            title: String(request.workflowLabel || requestedWorkflowId).trim(),
            outputType,
            needsImage: Boolean(request.needsImage),
            inputAssetType: request.needsImage ? 'image' : null,
            requiresAudio: false,
            runnable: true,
            fields,
          })
        }
        const getMcpPromptWorkflowManifest = (id) => (
          myWorkflowById.get(String(id || '').trim())
          || getWorkflowManifestByWorkflowId(String(id || '').trim())
        )
        const normalizeMcpPromptAssetFieldIds = (job = {}) => {
          const result = {}
          const direct = job?.assetFieldIds && typeof job.assetFieldIds === 'object'
            ? job.assetFieldIds
            : {}
          Object.entries(direct).forEach(([fieldId, assetId]) => {
            const key = String(fieldId || '').trim()
            const id = String(assetId || '').trim()
            if (key && id) result[key] = id
          })
          const referenceIds = Array.isArray(job?.referenceImages)
            ? job.referenceImages
            : Array.isArray(job?.referenceAssetIds)
              ? job.referenceAssetIds
              : []
          referenceIds.slice(0, 4).forEach((assetId, index) => {
            const id = String(assetId || '').trim()
            if (id) result[`referenceImage${index + 1}`] = id
          })
          for (let index = 1; index <= 4; index += 1) {
            const id = String(job?.[`referenceImage${index}`] || job?.[`referenceAssetId${index}`] || '').trim()
            if (id) result[`referenceImage${index}`] = id
          }
          return result
        }
        const requestedFolderIds = Array.from(new Set(
          requestedJobs
            .map((job) => String(job?.folderId || job?.outputFolderId || detail.folderId || detail.outputFolderId || '').trim())
            .filter(Boolean)
        ))
        if (requestedFolderIds.length > 0) {
          const existingFolderIds = new Set((useAssetsStore.getState().folders || []).map((folder) => folder?.id).filter(Boolean))
          const missingFolderIds = requestedFolderIds.filter((folderId) => !existingFolderIds.has(folderId))
          if (missingFolderIds.length > 0) {
            respond({ success: false, error: `Unknown asset folder ID${missingFolderIds.length === 1 ? '' : 's'}: ${missingFolderIds.join(', ')}`, status })
            return
          }
        }
        const assetById = new Map((assets || []).map((asset) => [asset?.id, asset]).filter(([id]) => Boolean(id)))
        const missingAssetIds = []
        const wrongTypeAssetFields = []
        for (const job of requestedJobs) {
          const manifest = getMcpPromptWorkflowManifest(job?.workflowId)
          const fieldsById = new Map((manifest?.fields || []).map((field) => [field?.id, field]).filter(([id]) => Boolean(id)))
          for (const [fieldId, assetId] of Object.entries(normalizeMcpPromptAssetFieldIds(job))) {
            const asset = assetById.get(assetId)
            if (!asset) {
              missingAssetIds.push(assetId)
              continue
            }
            const expectedType = fieldsById.get(fieldId)?.assetType
            if (expectedType && String(asset.type || '').toLowerCase() !== String(expectedType).toLowerCase()) {
              wrongTypeAssetFields.push(`${fieldId} expected ${expectedType}, got ${asset.type || 'unknown'} (${assetId})`)
            }
          }
        }
        if (missingAssetIds.length > 0) {
          respond({ success: false, error: `Unknown reference/input asset ID${missingAssetIds.length === 1 ? '' : 's'}: ${Array.from(new Set(missingAssetIds)).join(', ')}`, status })
          return
        }
        if (wrongTypeAssetFields.length > 0) {
          respond({ success: false, error: `Invalid reference/input asset type: ${wrongTypeAssetFields.join('; ')}`, status })
          return
        }

        for (const id of workflowIds) {
          const manifest = getMcpPromptWorkflowManifest(id)
          const label = getWorkflowDisplayLabel(id) || id
          if (!manifest) {
            respond({ success: false, error: `Unknown Velorn workflow: ${id}`, status })
            return
          }
          if (manifest.runnable === false) {
            respond({ success: false, error: `Workflow ${label} is a catalog preview and cannot be queued yet.`, status })
            return
          }
          if (manifest.requiresAudio) {
            respond({ success: false, error: `Workflow ${label} needs conditioning audio and can't be queued from prompt batches yet.`, status })
            return
          }
          if (manifest.needsImage) {
            // Image-input workflows (e.g. image-edit) queue from batches when
            // each job supplies its input via assetFieldIds.image/inputImage.
            for (const job of requestedJobs) {
              if (String(job?.workflowId || '').trim() !== id) continue
              const jobAssetFields = normalizeMcpPromptAssetFieldIds(job)
              const inputAssetId = String(jobAssetFields.image || jobAssetFields.inputImage || '').trim()
              if (!inputAssetId) {
                respond({ success: false, error: `Workflow ${label} needs an input image. Provide jobs[].assetFieldIds.image with a Velorn image asset id.`, status })
                return
              }
              const inputAsset = assetById.get(inputAssetId)
              if (inputAsset && String(inputAsset.type || '').toLowerCase() !== 'image') {
                respond({ success: false, error: `Workflow ${label} input must be an image asset; ${inputAssetId} is ${inputAsset.type || 'unknown'}.`, status })
                return
              }
            }
          }
          const requiredAssetFields = (manifest.fields || []).filter((field) => field?.type === 'assetSelect' && field.required)
          const missingRequiredAssetField = requestedJobs
            .filter((job) => String(job?.workflowId || '').trim() === id)
            .flatMap((job) => {
              const assetFieldIds = normalizeMcpPromptAssetFieldIds(job)
              return requiredAssetFields
                .filter((field) => !assetFieldIds[field.id])
                .map((field) => field.id)
            })[0]
          if (missingRequiredAssetField) {
            respond({ success: false, error: `Workflow ${label} needs asset field "${missingRequiredAssetField}". Provide it in jobs[].assetFieldIds or jobs[].referenceImages.`, status })
            return
          }
          if (!['image', 'video'].includes(manifest.outputType)) {
            respond({ success: false, error: `Workflow ${label} outputs ${manifest.outputType || 'an unsupported type'}; prompt batches currently support image and video only.`, status })
            return
          }
        }

        const connectedForQueue = await checkHttpConnection()
        status.isConnected = connectedForQueue
        if (!connectedForQueue && !allowQueueWhileWaiting) {
          respond({ success: false, error: 'ComfyUI is not connected yet. Start ComfyUI, then queue generation.', status })
          return
        }
        if (!connectedForQueue && launcherCanAutoStart) {
          void startComfyLauncher()
        }

        const dependencyWorkflowIds = workflowIds.filter((id) => !myWorkflowById.has(id))
        const depsOk = await validateDependenciesForQueue(dependencyWorkflowIds, 'MCP prompt generation batch')
        if (!depsOk) {
          respond({ success: false, error: 'Missing required workflow dependencies for this prompt generation batch.', status })
          return
        }

        const batchId = detail.batchId || `mcp_prompt_batch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
        const settings = detail.generationSettings || {}
        const finiteOrNull = (value) => {
          if (value === null || typeof value === 'undefined' || value === '') return null
          const parsed = Number(value)
          return Number.isFinite(parsed) ? parsed : null
        }
        const positiveOrNull = (value) => {
          const parsed = finiteOrNull(value)
          return parsed !== null && parsed > 0 ? parsed : null
        }
        const coerceResolution = (value, fallback) => {
          if (value && typeof value === 'object') {
            const width = Number(value.width)
            const height = Number(value.height)
            if (Number.isFinite(width) && Number.isFinite(height)) {
              return {
                width: Math.max(16, Math.round(width)),
                height: Math.max(16, Math.round(height)),
              }
            }
          }
          return fallback
        }

        const createdJobs = requestedJobs.map((request, index) => {
          const requestedWorkflowId = String(request?.workflowId || '').trim()
          const myWorkflow = myWorkflowById.get(requestedWorkflowId) || null
          const wfId = myWorkflow
            ? (myWorkflow.outputType === 'video' ? CUSTOM_GENERATE_VIDEO_WORKFLOW_ID : CUSTOM_GENERATE_IMAGE_WORKFLOW_ID)
            : requestedWorkflowId
          const manifest = myWorkflow || getWorkflowManifestByWorkflowId(wfId)
          const outputType = String(request.outputType || manifest?.outputType || 'image').toLowerCase()
          const jobCategory = outputType === 'video' ? 'video' : 'image'
          const fallbackResolution = jobCategory === 'image' ? effectiveImageResolution : resolution
          const jobResolution = coerceResolution(request.resolution || settings.resolution || detail.resolution, fallbackResolution)
          const jobDuration = jobCategory === 'video'
            ? (positiveOrNull(request.durationSeconds ?? request.duration ?? settings.durationSeconds ?? detail.durationSeconds ?? detail.duration) ?? positiveOrNull(duration) ?? 5)
            : 0
          const jobFps = jobCategory === 'video'
            ? (positiveOrNull(request.fps ?? settings.fps ?? detail.fps) ?? positiveOrNull(fps) ?? 24)
            : 0
          const jobSeed = finiteOrNull(request.seed) ?? Math.floor(Math.random() * 2147483647)
          const workflowLabel = String(request.workflowLabel || manifest?.title || getWorkflowDisplayLabel(wfId) || wfId || 'Generation').trim()
          const promptLabel = String(request.promptLabel || '').trim()
          const outputFolderId = String(request.folderId || request.outputFolderId || detail.folderId || detail.outputFolderId || '').trim() || null
          const assetFieldIds = normalizeMcpPromptAssetFieldIds(request)
          const primaryInputAssetId = manifest?.needsImage
            ? String(assetFieldIds.image || assetFieldIds.inputImage || '').trim() || null
            : null
          const primaryInputAsset = primaryInputAssetId ? assetById.get(primaryInputAssetId) : null

          const jobOverrides = {
            category: jobCategory,
            workflowId: wfId,
            workflowLabel,
            needsImage: Boolean(manifest?.needsImage),
            inputAssetType: manifest?.needsImage ? 'image' : null,
            inputAssetId: primaryInputAssetId,
            inputAssetName: primaryInputAsset?.name || '',
            inputFromTimelineFrame: false,
            audioAssetId: null,
            audioAssetName: '',
            assetFieldIds,
            referenceAssetId1: null,
            referenceAssetId2: null,
            prompt: String(request.prompt || '').trim(),
            negativePrompt: String(request.negativePrompt ?? detail.negativePrompt ?? negativePrompt ?? '').trim(),
            seed: jobSeed,
            duration: jobDuration,
            fps: jobFps,
            resolution: jobResolution,
            folderId: outputFolderId,
            status: 'queued',
            progress: 0,
            mcpBatch: {
              id: batchId,
              action: 'queue_prompt_generation_batch',
              requestedWorkflowId: myWorkflow ? requestedWorkflowId : null,
              index: index + 1,
              total: requestedJobs.length,
              promptLabel: promptLabel || null,
              promptIndex: Number(request.promptIndex) || null,
              promptCount: Number(request.promptCount) || null,
              workflowVariation: Number(request.variation) || null,
              workflowVariationCount: Number(request.variationCount) || null,
            },
            customWorkflow: myWorkflow ? {
              name: myWorkflow.title,
              libraryId: myWorkflow.libraryId,
              agentControlled: true,
              outputType: myWorkflow.outputType,
              requiresInputImage: myWorkflow.needsImage,
            } : undefined,
          }
          if (Object.prototype.hasOwnProperty.call(request, 'generateAudio')) {
            jobOverrides.generateAudio = Boolean(request.generateAudio)
          }
          return createQueuedJob(jobOverrides)
        })

        setFormError(null)
        setGenerationQueue((prev) => [...prev, ...createdJobs])
        addComfyLog('status', `MCP queued ${createdJobs.length} prompt generation job${createdJobs.length === 1 ? '' : 's'}.`)

        respond({
          success: true,
          previewOnly: false,
          action: 'queue_prompt_generation_batch',
          message: `Queued ${createdJobs.length} prompt generation job${createdJobs.length === 1 ? '' : 's'}.`,
          status: {
            ...status,
            queuedCount: status.queuedCount + createdJobs.length,
          },
          jobs: createdJobs.map((job) => ({
            id: job.id,
            workflowId: job.mcpBatch?.requestedWorkflowId || job.workflowId,
            executionWorkflowId: job.mcpBatch?.requestedWorkflowId ? job.workflowId : undefined,
            workflowLabel: job.workflowLabel,
            category: job.category,
            prompt: job.prompt,
            seed: job.seed,
            duration: job.duration,
            fps: job.fps,
            resolution: job.resolution,
            assetFieldIds: job.assetFieldIds || {},
            generateAudio: job.generateAudio ?? null,
            folderId: job.folderId || null,
            status: job.status,
          })),
        })
      }

      void run().catch((error) => {
        respond({
          success: false,
          error: error instanceof Error ? error.message : String(error || 'Could not queue prompt generation batch.'),
        })
      })
    }

    window.addEventListener('comfystudio-mcp-queue-prompt-generation-batch', handler)
    return () => window.removeEventListener('comfystudio-mcp-queue-prompt-generation-batch', handler)
  }, [
    addComfyLog,
    allowQueueWhileWaiting,
    checkHttpConnection,
    createQueuedJob,
    duration,
    effectiveImageResolution,
    fps,
    isConnected,
    launcherCanAutoStart,
    negativePrompt,
    resolution,
    validateDependenciesForQueue,
  ])

  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail || {}
      const respond = typeof detail.respond === 'function' ? detail.respond : null
      if (!respond) return

      const workflowId = String(detail.workflowId || '').trim()
      const batchId = String(detail.batchId || '').trim()
      const requestedJobIds = new Set(
        (Array.isArray(detail.jobIds) ? detail.jobIds : [])
          .map((value) => String(value || '').trim())
          .filter(Boolean)
      )
      const includeDone = detail.includeDone !== false
      const limit = Math.max(1, Math.min(500, Math.floor(Number(detail.limit) || 100)))
      let jobs = [...queueRef.current]
      if (workflowId) jobs = jobs.filter((job) => (
        String(job?.workflowId || '') === workflowId
        || String(job?.mcpBatch?.requestedWorkflowId || '') === workflowId
      ))
      if (batchId) jobs = jobs.filter((job) => String(job?.mcpBatch?.id || '') === batchId)
      if (requestedJobIds.size > 0) jobs = jobs.filter((job) => requestedJobIds.has(String(job?.id || '')))
      if (!includeDone) jobs = jobs.filter((job) => !['done', 'error', 'cancelled'].includes(String(job?.status || '').toLowerCase()))
      jobs = jobs.slice(-limit).reverse()

      respond({
        success: true,
        action: 'get_generation_queue_status',
        count: jobs.length,
        activeCount: jobs.filter((job) => ACTIVE_JOB_STATUSES.includes(job?.status)).length,
        jobs: jobs.map((job) => ({
          id: job.id,
          workflowId: job.mcpBatch?.requestedWorkflowId || job.workflowId,
          executionWorkflowId: job.mcpBatch?.requestedWorkflowId ? job.workflowId : undefined,
          workflowLabel: job.workflowLabel,
          status: job.status,
          progress: Number(job.progress) || 0,
          promptId: job.promptId || null,
          promptLabel: job.mcpBatch?.promptLabel || null,
          batchId: job.mcpBatch?.id || null,
          duration: job.apiParameterSemantics ? null : job.duration || null,
          conditioningAudio: job.conditioningAudio || null,
          resolution: job.apiParameterSemantics ? null : job.resolution || null,
          ...(job.apiParameterSemantics ? {
            fps: null,
            requestedMetadata: job.apiParameterSemantics.requestedMetadata,
            apiParameterSemantics: job.apiParameterSemantics,
            warnings: job.apiParameterSemantics.warnings,
          } : {}),
          resultAssetIds: Array.isArray(job.resultAssetIds) ? job.resultAssetIds : [],
          error: job.error || null,
        })),
      })
    }

    window.addEventListener('comfystudio-mcp-get-generation-queue-status', handler)
    return () => window.removeEventListener('comfystudio-mcp-get-generation-queue-status', handler)
  }, [])

  // Poll for result
  const pollForResult = async (promptId, wfId, onProgress, expectedOutputPrefix = '') => {
    // Hard absolute cap (belt-and-suspenders). Long video workflows like
    // WAN 2.2 14B i2v routinely take 15–45 minutes on a single 24 GB GPU,
    // so a static 10-minute ceiling was falsely flagging healthy runs as
    // "finished but no output detected". Fall back to idle-activity
    // detection instead of a fixed wall clock.
    const MAX_TOTAL_MS = 4 * 60 * 60 * 1000 // 4 hours absolute ceiling
    const IDLE_TIMEOUT_MS = 10 * 60 * 1000 // bail if no WS activity for 10 min
    const POLL_INTERVAL_MS = 1000
    let consecutivePollErrors = 0
    const maxConsecutivePollErrors = 15

    // Track websocket activity for this specific promptId so we can tell
    // a long-running generation apart from a dead/stalled one.
    const startedAt = Date.now()
    let lastActivityAt = startedAt
    let wsReportedSuccess = false
    let wsReportedComplete = false // executing=null fires on both success and error
    const matchesPrompt = (pid) => !pid || !promptId || String(pid) === String(promptId)
    const bumpActivity = (evt) => {
      if (!evt) return
      if (matchesPrompt(evt.promptId)) lastActivityAt = Date.now()
    }
    const onExecutionSuccess = (evt) => {
      if (matchesPrompt(evt?.promptId)) {
        wsReportedSuccess = true
        lastActivityAt = Date.now()
      }
    }
    const onExecutingComplete = (evt) => {
      if (matchesPrompt(evt?.promptId)) {
        wsReportedComplete = true
        lastActivityAt = Date.now()
      }
    }
    const wsSubs = [
      ['progress', bumpActivity],
      ['executing', bumpActivity],
      ['executed', bumpActivity],
      ['execution_start', bumpActivity],
      ['execution_cached', bumpActivity],
      ['execution_success', onExecutionSuccess],
      ['execution_error', bumpActivity],
      ['execution_interrupted', bumpActivity],
      ['complete', onExecutingComplete],
    ]
    for (const [evt, fn] of wsSubs) {
      try { comfyui.on(evt, fn) } catch (_) { /* ignore */ }
    }
    const detachWsListeners = () => {
      for (const [evt, fn] of wsSubs) {
        try { comfyui.off(evt, fn) } catch (_) { /* ignore */ }
      }
    }

    // Helper: extract filename from various ComfyUI API formats (old dict-based and new SavedResult)
    const getFilename = (item) => item?.filename || item?.file || item?.name
    const getSubfolder = (item) => item?.subfolder || item?.sub_folder || ''
    const getOutputType = (item) => item?.type || item?.folder_type || 'output'

    // Helper: check if a filename looks like a video file
    const isVideoFilename = (fn) => typeof fn === 'string' && /\.(mp4|webm|gif|mov|avi|mkv)$/i.test(fn)
    // Helper: check if a filename looks like an image file
    const isImageFilename = (fn) => typeof fn === 'string' && /\.(png|jpg|jpeg|webp|bmp|tiff)$/i.test(fn)
    // Helper: check if a filename looks like an audio file
    const isAudioFilename = (fn) => typeof fn === 'string' && /\.(mp3|wav|ogg|flac|aac|m4a)$/i.test(fn)

    const normalizedExpectedPrefix = String(expectedOutputPrefix || '')
      .trim()
      .split('/')
      .pop()
      .toLowerCase()
    const matchesExpectedPrefix = (filename) => {
      if (!normalizedExpectedPrefix) return true
      return String(filename || '').toLowerCase().startsWith(normalizedExpectedPrefix)
    }

    // Helper: try to extract a media result from a single output item
    const extractFromItem = (item) => {
      const fn = getFilename(item)
      if (!fn) return null
      return { filename: fn, subfolder: getSubfolder(item), outputType: getOutputType(item) }
    }
    const isInputOutputType = (info) => String(info?.outputType || '').toLowerCase() === 'input'
    const scoreOutput = (info) => {
      const outputType = String(info?.outputType || '').toLowerCase()
      const subfolder = String(info?.subfolder || '').toLowerCase()
      let score = 0
      if (outputType === 'output') score += 100
      if (outputType === 'temp') score -= 50
      if (subfolder.includes('video')) score += 10
      return score
    }
    const pickBestFromItems = (items, predicate) => {
      if (!Array.isArray(items) || items.length === 0) return null
      const candidates = items
        .map(extractFromItem)
        .filter((info) => info && (!predicate || predicate(info)))
      if (candidates.length === 0) return null
      candidates.sort((a, b) => scoreOutput(b) - scoreOutput(a))
      return candidates[0]
    }

    // Prefix-agnostic scan. Used as a last-resort fallback when the strict
    // prefix-bound scan comes up empty but ComfyUI reported the prompt as
    // completed. The history response is already scoped to this promptId
    // (`/history/<id>`), so any output file we see here is guaranteed to
    // belong to *this* generation — the prefix match only existed as a
    // belt-and-suspenders extra check. When ComfyUI sanitizes or truncates
    // the filename (long job IDs, odd characters, custom nodes that mangle
    // the prefix) the strict scan silently drops a valid result; this
    // fallback recovers it.
    const scanOutputsAnyPrefix = (outputsMap, { preferVideo = false } = {}) => {
      if (!outputsMap || typeof outputsMap !== 'object') return null
      const collected = [] // { kind, filename, subfolder, outputType, nodeId, key }
      for (const nodeId of Object.keys(outputsMap)) {
        const nodeOut = outputsMap[nodeId]
        if (!nodeOut || typeof nodeOut !== 'object') continue
        for (const key of Object.keys(nodeOut)) {
          const val = nodeOut[key]
          if (!Array.isArray(val) || val.length === 0) continue
          for (const item of val) {
            const info = extractFromItem(item)
            if (!info || isInputOutputType(info)) continue
            let kind = null
            if (isVideoFilename(info.filename)) kind = 'video'
            else if (isAudioFilename(info.filename)) kind = 'audio'
            else if (isImageFilename(info.filename)) kind = 'image'
            if (!kind) continue
            collected.push({ kind, nodeId, key, ...info })
          }
        }
      }
      if (collected.length === 0) return null
      collected.sort((a, b) => {
        if (preferVideo) {
          const av = a.kind === 'video' ? 1 : 0
          const bv = b.kind === 'video' ? 1 : 0
          if (av !== bv) return bv - av
        }
        return scoreOutput(b) - scoreOutput(a)
      })
      const picked = collected[0]
      if (picked.kind === 'video') {
        return { type: 'video', filename: picked.filename, subfolder: picked.subfolder, outputType: picked.outputType }
      }
      if (picked.kind === 'audio') {
        return { type: 'audio', filename: picked.filename, subfolder: picked.subfolder, outputType: picked.outputType }
      }
      const imageItems = collected
        .filter((c) => c.kind === 'image')
        .map((c) => ({ type: 'image', filename: c.filename, subfolder: c.subfolder, outputType: c.outputType }))
      if (imageItems.length > 0) return { type: 'images', items: imageItems }
      return null
    }

    try {
    let stalledBail = false
    // Hysteresis: once ComfyUI reports success over WS we fetch a few more
    // times if outputs haven't appeared yet (SaveVideo/ffmpeg can finish
    // writing a split second after the success event fires).
    let postSuccessTries = 0
    const MAX_POST_SUCCESS_TRIES = 8
    while (true) {
      const now = Date.now()
      const elapsed = now - startedAt
      const idleFor = now - lastActivityAt
      if (elapsed > MAX_TOTAL_MS) break
      if (!wsReportedSuccess && idleFor > IDLE_TIMEOUT_MS) {
        stalledBail = true
        break
      }
      if (wsReportedSuccess && postSuccessTries >= MAX_POST_SUCCESS_TRIES) break

      await new Promise(r => setTimeout(r, POLL_INTERVAL_MS))
      if (wsReportedSuccess) postSuccessTries += 1

      // Progress heuristic: map elapsed time onto a slow 0→90 curve until
      // we get a real completion signal. (Real fine-grained % comes from
      // the WS `progress` event stream that useComfyUI listens to.)
      const progressPct = Math.min(90, (elapsed / (15 * 60 * 1000)) * 90)
      onProgress(progressPct)

      try {
        const history = await comfyui.getHistory(promptId)
        consecutivePollErrors = 0
        // ComfyUI may return { [promptId]: { outputs } } or (for /history/id) { outputs } at top level
        const outputs = history?.[promptId]?.outputs ?? history?.outputs
        const topStatus = history?.[promptId]?.status ?? history?.status

        // Short-circuit on ComfyUI execution errors. If the prompt failed
        // (e.g. OOM, bad input, crashed custom node) ComfyUI marks the
        // history entry with status_str='error' and completed=false. The
        // old success-only check meant we kept polling for the full 10
        // minute window before giving up with a misleading "output could
        // not be detected" message. Instead, surface the real cause.
        if (topStatus && topStatus.status_str === 'error') {
          let errNodeId = null
          let errNodeType = null
          let errMessage = null
          const msgs = Array.isArray(topStatus.messages) ? topStatus.messages : []
          for (let mi = msgs.length - 1; mi >= 0; mi -= 1) {
            const entry = msgs[mi]
            if (!Array.isArray(entry) || entry.length < 2) continue
            const [evtName, evtData] = entry
            if (evtName === 'execution_error' && evtData && typeof evtData === 'object') {
              errNodeId = evtData.node_id != null ? String(evtData.node_id) : null
              errNodeType = evtData.node_type ? String(evtData.node_type) : null
              errMessage = typeof evtData.exception_message === 'string'
                ? evtData.exception_message
                : null
              break
            }
            if (evtName === 'execution_interrupted' && evtData && typeof evtData === 'object') {
              errNodeId = evtData.node_id != null ? String(evtData.node_id) : null
              errNodeType = evtData.node_type ? String(evtData.node_type) : null
              errMessage = 'Execution interrupted'
              break
            }
          }
          const nodeLabel = errNodeId
            ? `node ${errNodeId}${errNodeType ? ` (${errNodeType})` : ''}`
            : 'unknown node'
          const friendly = errMessage
            ? `ComfyUI failed at ${nodeLabel}: ${errMessage}`
            : `ComfyUI reported an execution error at ${nodeLabel}`
          try {
            window.electronAPI?.comfyLauncher?.appendLog?.({
              stream: 'event',
              text: `✗ Prompt ${String(promptId || '').slice(0, 8)}: ${friendly}`,
            })
          } catch (_) { /* ignore */ }
          console.error('[pollForResult]', friendly, { promptId, messages: msgs })
          const err = new Error(friendly)
          err.comfyNodeId = errNodeId
          err.comfyNodeType = errNodeType
          err.isComfyExecutionError = true
          throw err
        }

        if (!outputs || typeof outputs !== 'object') continue

        // ── VIDEO detection: scan ALL nodes, ALL keys ──
        // Collect every matching video: multi-output templates (e.g. imported
        // graphs that save both a result and a side-by-side comparison) write
        // more than one, and returning only the first drops the real output.
        const videos = []
        const videoSignatures = new Set()
        const pushUniqueVideo = (info) => {
          if (!info?.filename) return
          const signature = `${info.filename}|${info.subfolder || ''}|${info.outputType || 'output'}`
          if (videoSignatures.has(signature)) return
          videoSignatures.add(signature)
          videos.push(info)
        }
        for (const nodeId of Object.keys(outputs)) {
          const nodeOut = outputs[nodeId]
          if (!nodeOut || typeof nodeOut !== 'object') continue

          // Check known video array keys
          for (const key of ['videos', 'gifs', 'video']) {
            const items = nodeOut[key]
            if (Array.isArray(items) && items.length > 0) {
              const info = pickBestFromItems(items, (entry) => (
                isVideoFilename(entry.filename) && matchesExpectedPrefix(entry.filename) && !isInputOutputType(entry)
              ))
              if (info) {
                console.log(`[pollForResult] Found video in node ${nodeId}.${key}:`, info)
                pushUniqueVideo(info)
              }
            }
          }

          // Check ANY array-valued key for items with video-like filenames
          for (const key of Object.keys(nodeOut)) {
            if (['videos', 'gifs', 'video'].includes(key)) continue // already checked
            const val = nodeOut[key]
            if (Array.isArray(val) && val.length > 0) {
              const info = pickBestFromItems(val, (entry) => (
                isVideoFilename(entry.filename) && matchesExpectedPrefix(entry.filename) && !isInputOutputType(entry)
              ))
              if (info && isVideoFilename(info.filename)) {
                console.log(`[pollForResult] Found video in node ${nodeId}.${key} (by extension):`, info)
                pushUniqueVideo(info)
              }
            }
          }
        }
        if (videos.length === 1) return { type: 'video', ...videos[0] }
        if (videos.length > 1) return { type: 'videos', items: videos.map((info) => ({ type: 'video', ...info })) }

        // ── IMAGE detection: scan ALL nodes, ALL keys ──
        const images = []
        const imageSignatures = new Set()
        const pushUniqueImage = (info) => {
          if (!info || !info.filename) return
          const signature = `${info.filename}|${info.subfolder || ''}|${info.outputType || 'output'}`
          if (imageSignatures.has(signature)) return
          imageSignatures.add(signature)
          images.push({ type: 'image', ...info })
        }
        for (const nodeId of Object.keys(outputs)) {
          const nodeOut = outputs[nodeId]
          if (!nodeOut || typeof nodeOut !== 'object') continue

          // Check known image key
          if (Array.isArray(nodeOut.images)) {
            for (const img of nodeOut.images) {
              const info = extractFromItem(img)
              if (
                info &&
                isImageFilename(info.filename) &&
                matchesExpectedPrefix(info.filename) &&
                !isInputOutputType(info)
              ) {
                pushUniqueImage(info)
              }
            }
          }

          // Check any other array key with image-like filenames
          for (const key of Object.keys(nodeOut)) {
            if (key === 'images') continue
            const val = nodeOut[key]
            if (Array.isArray(val) && val.length > 0) {
              for (const item of val) {
                const info = extractFromItem(item)
                if (info && isImageFilename(info.filename) && matchesExpectedPrefix(info.filename) && !isInputOutputType(info)) {
                  pushUniqueImage(info)
                }
              }
            }
          }
        }
        if (images.length > 0) {
          console.log(`[pollForResult] Found ${images.length} image(s):`, images)
          return { type: 'images', items: images }
        }

        // ── AUDIO detection: scan ALL nodes, ALL keys ──
        for (const nodeId of Object.keys(outputs)) {
          const nodeOut = outputs[nodeId]
          if (!nodeOut || typeof nodeOut !== 'object') continue

          // Check known audio key
          if (nodeOut.audio) {
            const aud = Array.isArray(nodeOut.audio) ? nodeOut.audio[0] : nodeOut.audio
            const info = extractFromItem(aud)
            if (info && matchesExpectedPrefix(info.filename) && !isInputOutputType(info)) {
              console.log(`[pollForResult] Found audio in node ${nodeId}:`, info)
              return { type: 'audio', ...info }
            }
          }

          // Check any array key with audio-like filenames
          for (const key of Object.keys(nodeOut)) {
            if (key === 'audio') continue
            const val = nodeOut[key]
            if (Array.isArray(val) && val.length > 0) {
              const info = extractFromItem(val[0])
              if (info && isAudioFilename(info.filename) && matchesExpectedPrefix(info.filename) && !isInputOutputType(info)) {
                console.log(`[pollForResult] Found audio in node ${nodeId}.${key} (by extension):`, info)
                return { type: 'audio', ...info }
              }
            }
          }
        }

        // Check status for completion - if completed but nothing found, log and keep trying briefly
        const status = history?.[promptId]?.status ?? history?.status
        if (status?.completed || status?.status_str === 'success') {
          // Log the full outputs for debugging
          console.warn('[pollForResult] Generation completed but no output detected. Full outputs:', JSON.stringify(outputs, null, 2))
          console.warn('[pollForResult] Output node keys:', Object.keys(outputs))
          for (const nodeId of Object.keys(outputs)) {
            console.warn(`[pollForResult] Node ${nodeId} keys:`, Object.keys(outputs[nodeId] || {}))
          }
          // Give it a few more tries in case outputs are still being written
          const preferVideoFallback = isSingleVideoWorkflowId(wfId)
          let retryOutputs = null
          if (Date.now() - startedAt < MAX_TOTAL_MS - 5000) {
            onProgress(92)
            await new Promise(r => setTimeout(r, 2000))
            // Re-fetch and try once more
            const retryHistory = await comfyui.getHistory(promptId)
            retryOutputs = retryHistory?.[promptId]?.outputs ?? retryHistory?.outputs
            if (retryOutputs && typeof retryOutputs === 'object') {
              // Re-run the strict scan first — outputs may have finished
              // flushing during the 2s wait.
              for (const nodeId of Object.keys(retryOutputs)) {
                const nodeOut = retryOutputs[nodeId]
                if (!nodeOut || typeof nodeOut !== 'object') continue
                for (const key of Object.keys(nodeOut)) {
                  const val = nodeOut[key]
                  if (Array.isArray(val) && val.length > 0) {
                    const info = pickBestFromItems(val, (entry) => matchesExpectedPrefix(entry.filename) && !isInputOutputType(entry))
                    if (info) {
                      console.log(`[pollForResult] Retry found result in node ${nodeId}.${key}:`, info)
                      if (isVideoFilename(info.filename)) return { type: 'video', ...info }
                      if (isAudioFilename(info.filename)) return { type: 'audio', ...info }
                      if (isImageFilename(info.filename)) return { type: 'images', items: [{ type: 'image', ...info }] }
                      if (preferVideoFallback) return { type: 'video', ...info }
                      return { type: 'images', items: [{ type: 'image', ...info }] }
                    }
                  }
                }
              }
            }
          }

          // Last resort: drop the prefix constraint. The history is already
          // scoped to this promptId, so any non-input output file in the
          // response is necessarily from *this* generation. This recovers
          // the WAN 2.2 / LTX2 "finished but could not find the video
          // output" failure mode where ComfyUI sanitizes the filename (or
          // a custom node mangles the prefix) just enough to break the
          // strict scan.
          const fallbackOutputs = retryOutputs && typeof retryOutputs === 'object' ? retryOutputs : outputs
          const fallback = scanOutputsAnyPrefix(fallbackOutputs, { preferVideo: preferVideoFallback })
          if (fallback) {
            const diag = fallback.type === 'images'
              ? `prefix-agnostic fallback matched ${fallback.items.length} image(s); first=${fallback.items[0]?.filename}`
              : `prefix-agnostic fallback matched ${fallback.type}=${fallback.filename}`
            console.warn(`[pollForResult] ${diag}. Expected prefix was "${normalizedExpectedPrefix}".`)
            try {
              window.electronAPI?.comfyLauncher?.appendLog?.({
                stream: 'event',
                text: `! Prompt ${String(promptId || '').slice(0, 8)}: output filename did not match expected prefix "${normalizedExpectedPrefix}". Recovered via fallback (${diag}).`,
              })
            } catch (_) { /* ignore */ }
            return fallback
          }

          // Absolutely nothing found. Surface enough diagnostic info for
          // the user to see in the launcher log what ComfyUI actually
          // returned — otherwise the failure is silent from the user's
          // perspective ("generation finished but output missing").
          try {
            const diagOutputs = fallbackOutputs || {}
            const nodeSummaries = Object.keys(diagOutputs).map((nodeId) => {
              const keys = Object.keys(diagOutputs[nodeId] || {})
              return `${nodeId}=[${keys.join(',') || 'empty'}]`
            })
            window.electronAPI?.comfyLauncher?.appendLog?.({
              stream: 'event',
              text: `✗ Prompt ${String(promptId || '').slice(0, 8)}: completed but no usable output found. Expected prefix "${normalizedExpectedPrefix}". Node outputs: ${nodeSummaries.join(' ') || '(none)'}`,
            })
            console.error('[pollForResult] Retry also found nothing. Outputs:', JSON.stringify(diagOutputs, null, 2))
          } catch (_) { /* ignore */ }
          break
        }

      } catch (err) {
        if (err && err.isComfyExecutionError) {
          throw err
        }
        consecutivePollErrors += 1
        console.warn(`Poll error (${consecutivePollErrors}/${maxConsecutivePollErrors}):`, err)
        if (consecutivePollErrors >= maxConsecutivePollErrors) {
          throw new Error('Lost connection to ComfyUI while waiting for generation result')
        }
      }
    }

    // Loop exited without finding output.
    if (stalledBail) {
      const minutes = Math.round(IDLE_TIMEOUT_MS / 60000)
      const msg = `ComfyUI stopped reporting progress for more than ${minutes} minutes. The generation may be stuck or ComfyUI may have crashed.`
      try {
        window.electronAPI?.comfyLauncher?.appendLog?.({
          stream: 'event',
          text: `✗ Prompt ${String(promptId || '').slice(0, 8)}: ${msg}`,
        })
      } catch (_) { /* ignore */ }
      throw new Error(msg)
    }
    return null
    } finally {
      detachWsListeners()
    }
  }

  // Save generation result to project assets
  const saveGenerationResult = async (result, wfId, job) => {
    const isYue2Music = (job?.workflowId || wfId) === 'music-gen-yue2'
    const targetProjectHandle = isYue2Music ? job?.originProject?.handle : (job?.originProject?.handle || currentProjectHandle)
    if (isYue2Music && !targetProjectHandle) throw new Error('The YuE2 job has no origin project. Its audio remains in ComfyUI output for recovery.')
    if (!targetProjectHandle) return { didImportAny: false, importedAssets: [] }
    const importsIntoActiveProject = areProjectHandlesSame(targetProjectHandle, currentProjectHandle)
    // Generation and downloads can outlive the render that started them.
    // For YuE2, decide against the live store at each mutation boundary.
    const shouldImportIntoActiveProject = () => isYue2Music
      ? areProjectHandlesSame(targetProjectHandle, useProjectStore.getState().currentProjectHandle)
      : importsIntoActiveProject
    let didImportAny = false
    const importedAssets = []

    const markImportedSignature = (type, filename, subfolder = '', outputType = 'output') => {
      if (!filename) return false
      const signature = `${type}:${filename}|${subfolder}|${outputType}`
      if (importedMediaSignaturesRef.current.has(signature)) return true
      importedMediaSignaturesRef.current.add(signature)
      return false
    }

    const jobPrompt = job?.prompt || ''
    const jobTags = job?.musicTags || ''
    const autoName = generateName(jobPrompt || jobTags || wfId)
    const directorMeta = job?.yolo && typeof job.yolo === 'object' ? { ...job.yolo } : null
    const shortFilmMeta = job?.shortFilm && typeof job.shortFilm === 'object' ? { ...job.shortFilm } : null
    const resolvedName = directorMeta
      ? buildDirectorAssetDisplayName(directorMeta, job?.workflowId || wfId)
      : autoName
    const jobDuration = job?.duration
    const jobFps = job?.fps
    const jobResolution = job?.resolution
    const jobSeed = job?.seed
    const sanitizeFolderSegment = (value, fallback = 'Workflow') => {
      const cleaned = String(value || fallback)
        .replace(/[<>:"/\\|?*\u0000-\u001F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      return cleaned || fallback
    }
    const getWorkflowFolderName = (kind) => sanitizeFolderSegment(
      buildDirectorGeneratedFolderName(directorMeta, job?.workflowId || wfId, kind)
        || job?.workflowLabel
        || getWorkflowDisplayLabel(job?.workflowId || wfId)
        || wfId,
      'Workflow'
    )
    const generatedFolderPath = (kind) => [
      ...(GENERATED_ASSET_FOLDERS[kind] || ['Generated']),
      getWorkflowFolderName(kind),
    ]
    const requestedOutputFolderId = String(job?.folderId || job?.outputFolderId || '').trim() || null
    const activeFolderExists = (folderId) => {
      if (!folderId || !shouldImportIntoActiveProject()) return false
      return (useAssetsStore.getState().folders || []).some((folder) => folder?.id === folderId)
    }
    const getGeneratedFolderId = (kind, pathSegments) => {
      if (!shouldImportIntoActiveProject()) return null
      if (requestedOutputFolderId && activeFolderExists(requestedOutputFolderId)) return requestedOutputFolderId
      return ensureAssetFolderPath(pathSegments || generatedFolderPath(kind))
    }
    const saveImportedAssetRecord = async (assetRecord, folderPathSegments) => {
      if (shouldImportIntoActiveProject()) {
        const addedAsset = addAsset(isYue2Music
          ? { ...assetRecord, folderId: getGeneratedFolderId('audio', folderPathSegments) }
          : assetRecord)
        try {
          await saveProject()
        } catch (error) {
          console.warn('Failed to immediately save generated asset to active project:', error)
        }
        return addedAsset
      }
      const persistedAsset = await appendAssetToProjectFile(targetProjectHandle, assetRecord, folderPathSegments)
      const projectLabel = job?.originProject?.name || job?.originProject?.path || 'origin project'
      addComfyLog('ok', `Imported ${assetRecord.name || assetRecord.type || 'asset'} into ${projectLabel}`)
      return persistedAsset
    }

    if (result.type === 'video' || result.type === 'videos') {
      const videoItems = (result.type === 'videos' ? result.items : [result]).filter(Boolean)
      const freshVideoItems = videoItems.filter((item) => {
        if (markImportedSignature('video', item.filename, item.subfolder, item.outputType)) {
          addComfyLog('status', `Skipped duplicate video import: ${item.filename}`)
          return false
        }
        return true
      })
      if (freshVideoItems.length === 0) {
        return { didImportAny: false, importedAssets }
      }
      const shortFilmVideoName = shortFilmMeta?.kind === 'shot-video'
        ? `VID ${String((Number(shortFilmMeta.shotIndex) || 0) + 1).padStart(2, '0')} - ${shortFilmMeta.shotTitle || 'Shot'}`
        : ''
      for (let videoIndex = 0; videoIndex < freshVideoItems.length; videoIndex += 1) {
        const item = freshVideoItems[videoIndex]
        const videoAssetName = `${shortFilmVideoName || resolvedName}${freshVideoItems.length > 1 ? ` (${videoIndex + 1})` : ''}`
        const gifOutput = isGifFilename(item.filename)
        const shouldNormalizeGif = gifOutput && canImportGifMedia()
        try {
          const videoFile = await comfyui.downloadVideo(item.filename, item.subfolder, item.outputType)
          const assetInfo = shouldNormalizeGif
            ? await importGifAsset(targetProjectHandle, videoFile)
            : await importAsset(targetProjectHandle, videoFile, 'video')
          const assetType = assetInfo?.type || 'video'
          const normalizedGif = assetInfo?.settings?.gifSource?.animated === true
          const assetFolderKind = assetType === 'image' ? 'image' : 'video'
          const assetFolderPath = generatedFolderPath(assetFolderKind)
          const assetFolderId = getGeneratedFolderId(assetFolderKind, assetFolderPath)
          const assetUrl = importsIntoActiveProject
            ? (assetInfo?.url || URL.createObjectURL(videoFile))
            : null
          const newAsset = await saveImportedAssetRecord({
            ...assetInfo,
            name: videoAssetName,
            type: assetType,
            url: assetUrl,
            prompt: jobPrompt,
            isImported: true,
            yolo: directorMeta || undefined,
            shortFilm: shortFilmMeta || undefined,
            folderId: assetFolderId,
            settings: {
              ...(assetInfo?.settings || {}),
              duration: normalizedGif ? assetInfo.duration : jobDuration,
              fps: normalizedGif ? assetInfo.fps : jobFps,
              resolution: jobResolution ? `${jobResolution.width}x${jobResolution.height}` : undefined,
              seed: jobSeed,
              inputAssetId: job?.inputAssetId || undefined,
              keyframeAssetId: job?.inputAssetId || shortFilmMeta?.keyframeAssetId || undefined,
            }
          }, assetFolderPath)
          if (newAsset) importedAssets.push(newAsset)
          didImportAny = true
          if (assetType === 'video' && isElectron() && importsIntoActiveProject && currentProjectHandle && newAsset?.absolutePath && !normalizedGif) {
            enqueuePlaybackTranscode(currentProjectHandle, newAsset.id, newAsset.absolutePath).catch(() => {})
            if (isProxyPlaybackEnabled()) {
              enqueueProxyTranscode(currentProjectHandle, newAsset.id, newAsset.absolutePath).catch(() => {})
            }
          }
        } catch (err) {
          console.error('Failed to save video:', err)
          if (shouldNormalizeGif) throw err
          if (!importsIntoActiveProject) throw err
          // Fallback: use ComfyUI URL
          const url = comfyui.getMediaUrl(item.filename, item.subfolder, item.outputType)
          const fallbackAsset = addAsset({
            name: videoAssetName,
            type: 'video',
            url,
            prompt: jobPrompt,
            yolo: directorMeta || undefined,
            shortFilm: shortFilmMeta || undefined,
            folderId: getGeneratedFolderId('video', generatedFolderPath('video')),
            settings: {
              duration: jobDuration,
              fps: jobFps,
              seed: jobSeed,
              inputAssetId: job?.inputAssetId || undefined,
              keyframeAssetId: job?.inputAssetId || shortFilmMeta?.keyframeAssetId || undefined,
            }
          })
          if (fallbackAsset) importedAssets.push(fallbackAsset)
          didImportAny = true
        }
      }
    } else if (result.type === 'images') {
      let generatedImageFolderId = null
      const generatedImageFolderPath = generatedFolderPath('image')
      const rawImageItems = Array.isArray(result.items) ? result.items : []
      const uniqueImageMap = new Map()
      for (const item of rawImageItems) {
        if (!item?.filename) continue
        const filenameOnly = String(item.filename).split(/[\\/]/).pop() || String(item.filename)
        const dedupeKey = filenameOnly.toLowerCase()
        const existing = uniqueImageMap.get(dedupeKey)
        if (!existing) {
          uniqueImageMap.set(dedupeKey, item)
          continue
        }
        const existingIsOutput = String(existing.outputType || '').toLowerCase() === 'output'
        const nextIsOutput = String(item.outputType || '').toLowerCase() === 'output'
        if (!existingIsOutput && nextIsOutput) uniqueImageMap.set(dedupeKey, item)
      }
      let imageItems = Array.from(uniqueImageMap.values())
      if (job?.workflowId === 'multi-angles' || job?.workflowId === 'multi-angles-scene') {
        imageItems = imageItems.slice(0, 8)
      }
      const shortFilmKeyframeName = shortFilmMeta?.kind === 'shot-keyframe'
        ? `KF ${String((Number(shortFilmMeta.shotIndex) || 0) + 1).padStart(2, '0')} - ${shortFilmMeta.shotTitle || 'Shot'}`
        : ''
      const peopleWizardAssetPrefix = String(job?.peopleWizard?.assetPrefix || '').trim()
      for (let imageIndex = 0; imageIndex < imageItems.length; imageIndex += 1) {
        const img = imageItems[imageIndex]
        if (markImportedSignature('image', img.filename, img.subfolder, img.outputType)) continue
        if (!generatedImageFolderId) {
          generatedImageFolderId = getGeneratedFolderId('image', generatedImageFolderPath)
        }
        try {
          const imageFile = await comfyui.downloadImage(img.filename, img.subfolder, img.outputType)
          const assetInfo = await importAsset(targetProjectHandle, imageFile, 'images')
          const blobUrl = importsIntoActiveProject ? URL.createObjectURL(imageFile) : null
          const wizardImageName = peopleWizardAssetPrefix ? buildPeopleWizardAssetName(peopleWizardAssetPrefix, 'image', resolvedName) : ''
          const baseImageName = wizardImageName || shortFilmKeyframeName || resolvedName
          const imageName = imageItems.length > 1 ? `${baseImageName}_I${imageIndex + 1}` : baseImageName
          const newAsset = await saveImportedAssetRecord({
            ...assetInfo,
            name: imageName,
            type: 'image',
            url: blobUrl,
            prompt: jobPrompt,
            isImported: true,
            yolo: directorMeta || undefined,
            shortFilm: shortFilmMeta || undefined,
            peopleWizard: job?.peopleWizard || undefined,
            folderId: generatedImageFolderId,
          }, generatedImageFolderPath)
          if (newAsset) importedAssets.push(newAsset)
          didImportAny = true
        } catch (err) {
          console.warn('Failed to save image:', err)
          if (!importsIntoActiveProject) throw err
          const url = comfyui.getMediaUrl(img.filename, img.subfolder, img.outputType)
          const wizardImageName = peopleWizardAssetPrefix ? buildPeopleWizardAssetName(peopleWizardAssetPrefix, 'image', resolvedName) : ''
          const baseImageName = wizardImageName || shortFilmKeyframeName || resolvedName
          const imageName = imageItems.length > 1 ? `${baseImageName}_I${imageIndex + 1}` : baseImageName
          const fallbackAsset = addAsset({
            name: imageName,
            type: 'image',
            url,
            prompt: jobPrompt,
            yolo: directorMeta || undefined,
            shortFilm: shortFilmMeta || undefined,
            peopleWizard: job?.peopleWizard || undefined,
            folderId: generatedImageFolderId,
          })
          if (fallbackAsset) importedAssets.push(fallbackAsset)
          didImportAny = true
        }
      }
    } else if (result.type === 'audio') {
      // Voice audition clip: cache the bytes globally (localStorage) keyed by
      // voice name and skip the normal project-asset save, so previews persist
      // across projects without cluttering any one project.
      if (directorMeta?.stage === 'voice-preview') {
        const voiceName = directorMeta?.voicePreviewVoice || job?.elevenLabsTts?.voice || ''
        try {
          const url = comfyui.getMediaUrl(result.filename, result.subfolder, result.outputType)
          const resp = await fetch(url)
          const blob = await resp.blob()
          const dataUrl = await blobToDataUrl(blob)
          if (voiceName && dataUrl) {
            setVoicePreviews((prev) => {
              const next = { ...prev, [voiceName]: dataUrl }
              try { localStorage.setItem(VOICE_PREVIEW_STORAGE_KEY, JSON.stringify(next)) } catch (_) { /* ignore quota */ }
              return next
            })
          }
          return { didImportAny: true, importedAssets: [] }
        } catch (err) {
          throw new Error(`Failed to cache voice preview: ${err?.message || err}`)
        }
      }
      if (markImportedSignature('audio', result.filename, result.subfolder, result.outputType)) {
        addComfyLog('status', `Skipped duplicate audio import: ${result.filename}`)
        return { didImportAny: false, importedAssets }
      }
      const generatedAudioFolderPath = generatedFolderPath('audio')
      const generatedAudioFolderId = getGeneratedFolderId('audio', generatedAudioFolderPath)
      const shortFilmVoiceName = shortFilmMeta?.kind === 'dialogue-voice'
        ? `VO ${String((Number(shortFilmMeta.lineIndex) || 0) + 1).padStart(2, '0')} - ${shortFilmMeta.speaker || 'Character'}`
        : ''
      try {
        const url = comfyui.getMediaUrl(result.filename, result.subfolder, result.outputType)
        const resp = await fetch(url)
        if (isYue2Music && !resp.ok) throw new Error(`YuE2 audio download failed (${resp.status}).`)
        const blob = await resp.blob()
        const file = new File([blob], result.filename, { type: isYue2Music ? 'audio/flac' : 'audio/mpeg' })
        const assetInfo = await importAsset(targetProjectHandle, file, 'audio')
        if (isYue2Music && (!Number.isFinite(Number(assetInfo.duration)) || Number(assetInfo.duration) <= 0)) {
          throw new Error(`YuE2 audio was saved, but its duration could not be read. Recover it from ${assetInfo.path || 'the origin project’s assets/audio folder'}.`)
        }
        const musicLength = isYue2Music ? resolveMusicLength({
          backend: 'yue2', lengthMode: job?.musicLengthMode, durationSeconds: job?.musicDuration,
        }) : null
        const completion = isYue2Music ? getMusicCompletion({ backend: 'yue2', ...musicLength }, assetInfo.duration) : null
        const blobUrl = shouldImportIntoActiveProject() ? URL.createObjectURL(file) : null
        const newAsset = await saveImportedAssetRecord({
          ...assetInfo,
          name: shortFilmVoiceName || (directorMeta ? resolvedName : autoName),
          type: 'audio',
          url: blobUrl,
          prompt: jobPrompt || jobTags,
          isImported: true,
          yolo: directorMeta || undefined,
          shortFilm: shortFilmMeta || undefined,
          folderId: generatedAudioFolderId,
          ...(isYue2Music ? {
            generatedMusic: {
              backend: 'yue2', version: 1, workflowId: 'music-gen-yue2',
              modelFiles: getMusicBackend('yue2').modelFiles,
              durationMode: 'maximum', lengthMode: musicLength.lengthMode, durationSeconds: musicLength.durationSeconds,
              measuredDurationSeconds: assetInfo.duration,
              completion,
              tags: jobTags, lyrics: job?.lyrics || '', instrumental: !String(job?.lyrics || '').trim(), seed: jobSeed,
            },
          } : {}),
          settings: isYue2Music
            ? { musicBackend: 'yue2', musicWorkflowVersion: 1, musicLengthMode: musicLength.lengthMode, maximumDuration: musicLength.durationSeconds, duration: assetInfo.duration, musicTags: jobTags || undefined }
            : { duration: job?.musicDuration, bpm: job?.bpm, keyscale: job?.keyscale, musicTags: jobTags || undefined, voice: shortFilmMeta?.voicePreset || job?.elevenLabsTts?.voice }
        }, generatedAudioFolderPath)
        if (completion?.warning) addComfyLog('warning', completion.warning)
        if (newAsset) importedAssets.push(newAsset)
        didImportAny = true
      } catch (err) {
        console.warn('Failed to save audio:', err)
        // Do not mark a temporary ComfyUI URL as a safely imported YuE2 take.
        if (isYue2Music) {
          importedMediaSignaturesRef.current.delete(`audio:${result.filename}|${result.subfolder || ''}|${result.outputType || 'output'}`)
          throw err
        }
        if (!importsIntoActiveProject) throw err
        const url = comfyui.getMediaUrl(result.filename, result.subfolder, result.outputType)
        const fallbackAsset = addAsset({
          name: shortFilmVoiceName || (directorMeta ? resolvedName : autoName),
          type: 'audio',
          url,
          prompt: jobPrompt || jobTags,
          yolo: directorMeta || undefined,
          shortFilm: shortFilmMeta || undefined,
          folderId: generatedAudioFolderId,
          settings: { duration: job?.musicDuration, bpm: job?.bpm, musicTags: jobTags || undefined },
        })
        if (fallbackAsset) importedAssets.push(fallbackAsset)
        didImportAny = true
      }
    }
    return { didImportAny, importedAssets }
  }

  const rememberLatestWorkflowPreview = useCallback((job, importedAssets = []) => {
    const previewAssets = importedAssets.filter((asset) => (
      asset?.url && ['video', 'image', 'audio'].includes(asset.type)
    ))
    const previewAsset = previewAssets[0] || importedAssets[0] || null
    if (!previewAsset || !job?.workflowId) return
    setLatestWorkflowPreview({
      workflowId: job.workflowId,
      asset: previewAsset,
      assets: previewAssets.length > 0 ? previewAssets : [previewAsset],
      index: 0,
      updatedAt: Date.now(),
    })
  }, [])

  const handleCreateAngleSheetForJob = useCallback(async (job) => {
    if (!job || !Array.isArray(job.resultAssetIds) || job.resultAssetIds.length === 0) return
    const targetProjectHandle = job?.originProject?.handle || currentProjectHandle
    if (!targetProjectHandle) {
      addComfyLog('error', 'Open or create a project before creating an angle sheet.')
      return
    }
    const directResultAssets = Array.isArray(job?.resultAssets)
      ? job.resultAssets.filter((asset) => asset?.type === 'image')
      : []
    const imageAssets = directResultAssets.length > 0
      ? directResultAssets
      : job.resultAssetIds
        .map((id) => assets.find((asset) => asset?.id === id) || null)
        .filter((asset) => asset?.type === 'image')
    if (imageAssets.length === 0) {
      addComfyLog('error', 'No generated image angles found for this job.')
      return
    }
    updateJob(job.id, { isCombiningAngles: true, combineError: null })
    try {
      const resolveAssetUrl = async (asset) => {
        if (asset?.path) {
          try { return await getProjectFileUrl(targetProjectHandle, asset.path) } catch (_) {}
        }
        return asset?.url || null
      }
      const loadImage = (src) => new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error(`Failed to load image: ${src}`))
        img.src = src
      })
      const urls = (await Promise.all(imageAssets.map(resolveAssetUrl))).filter(Boolean)
      if (urls.length === 0) throw new Error('Could not resolve generated image files')
      const images = await Promise.all(urls.map(loadImage))
      const cols = Math.min(4, Math.max(1, images.length))
      const rows = Math.ceil(images.length / cols)
      const cellWidth = 1024
      const cellHeight = 576
      const canvas = document.createElement('canvas')
      canvas.width = cols * cellWidth
      canvas.height = rows * cellHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas initialization failed')
      ctx.fillStyle = '#0b0e14'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      images.forEach((img, index) => {
        const col = index % cols
        const row = Math.floor(index / cols)
        const scale = Math.min(cellWidth / Math.max(1, img.width), cellHeight / Math.max(1, img.height))
        const drawW = Math.max(1, Math.floor(img.width * scale))
        const drawH = Math.max(1, Math.floor(img.height * scale))
        const x = col * cellWidth + Math.floor((cellWidth - drawW) / 2)
        const y = row * cellHeight + Math.floor((cellHeight - drawH) / 2)
        ctx.drawImage(img, x, y, drawW, drawH)
      })
      const sheetBlob = await new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Failed to export angle sheet'))), 'image/png')
      })
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const sourceAsset = imageAssets[0] || null
      const peopleWizardAssetPrefix = slugifyNameToken(
        job?.peopleWizard?.assetPrefix
          || inferPeopleWizardAssetPrefix(sourceAsset, '')
          || '',
        { fallback: '', maxLength: 48 }
      )
      const sheetBaseName = peopleWizardAssetPrefix
        ? buildPeopleWizardAssetName(peopleWizardAssetPrefix, 'sheet', 'angle_sheet')
        : `angle_sheet_${stamp}`
      const file = new File([sheetBlob], `${sheetBaseName}.png`, { type: 'image/png' })
      const assetInfo = await importAsset(targetProjectHandle, file, 'images')
      const newAsset = addAsset({
        name: `${sheetBaseName}.png`,
        type: 'image',
        path: assetInfo.path,
        url: areProjectHandlesSame(targetProjectHandle, currentProjectHandle) ? URL.createObjectURL(file) : null,
        peopleWizard: job?.peopleWizard ? {
          ...job.peopleWizard,
          assetPrefix: peopleWizardAssetPrefix || job.peopleWizard.assetPrefix || '',
        } : undefined,
      })
      if (!newAsset) throw new Error('Failed to register angle sheet in assets')
      await saveProject?.()
      updateJob(job.id, { angleSheetAssetId: newAsset.id, isCombiningAngles: false, combineError: null })
      addComfyLog('ok', `Angle sheet created: ${assetInfo.fileName}`)
      return newAsset
    } catch (error) {
      const message = error?.message || 'Failed to create angle sheet'
      updateJob(job.id, { isCombiningAngles: false, combineError: message })
      addComfyLog('error', message)
      return null
    }
  }, [addAsset, addComfyLog, assets, buildPeopleWizardAssetName, currentProjectHandle, inferPeopleWizardAssetPrefix, saveProject, updateJob])

  const runJob = useCallback(async (job) => {
    updateJob(job.id, { status: 'uploading', progress: 5, error: null })
    let importedAssets = []

    try {
      if (job.workflowId === 'music-gen-yue2' && !job?.originProject?.handle) {
        throw new Error('This YuE2 job has no origin project. Open a project and queue a new music take.')
      }
      let uploadedFilename = null
      // The real size of the input picture, so a video can take its shape.
      let inputPictureSize = null
      let uploadedVideoFilename = null
      let referenceFilenames = []
      let assetFieldFilenames = {}
      const outputToken = String(job.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_')
      const originProjectHandle = job?.originProject?.handle || currentProjectHandle
      const findJobAsset = (assetId, snapshotKey) => {
        if (!assetId) return null
        const liveAsset = assets.find((asset) => asset.id === assetId)
        if (liveAsset) return liveAsset
        if (snapshotKey && job?.sourceAssets?.[snapshotKey]?.id === assetId) {
          return job.sourceAssets[snapshotKey]
        }
        if (snapshotKey && job?.sourceAssets?.assetFields?.[snapshotKey]?.id === assetId) {
          return job.sourceAssets.assetFields[snapshotKey]
        }
        return null
      }
      const getJobAssetUrl = async (asset) => {
        if (!asset) return null
        if (asset.path && originProjectHandle) {
          try {
            return await getProjectFileUrl(originProjectHandle, asset.path)
          } catch (_) {
            // Fall back to the session URL below if the project file URL cannot be resolved.
          }
        }
        return asset.url || null
      }
      const getJobAssetPath = async (asset) => {
        if (!asset) return null
        if (asset.absolutePath) return asset.absolutePath
        if (asset.path && typeof originProjectHandle === 'string' && window.electronAPI?.pathJoin) {
          try {
            return await window.electronAPI.pathJoin(originProjectHandle, asset.path)
          } catch (_) {
            return null
          }
        }
        return null
      }
      const getUploadExtension = (asset, blob, fallbackName) => {
        // Prefer the stored container over user-facing names. Imported GIF
        // animations keep a .gif display name but own MP4/WebM media.
        for (const candidate of [asset?.path, asset?.absolutePath].filter(Boolean)) {
          const match = String(candidate).match(/\.([a-zA-Z0-9]{1,8})(?:[?#].*)?$/)
          if (match) return `.${match[1].toLowerCase()}`
        }
        const mimeType = blob?.type || asset?.mimeType || ''
        if (mimeType.includes('jpeg')) return '.jpg'
        if (mimeType.includes('png')) return '.png'
        if (mimeType.includes('webp')) return '.webp'
        if (mimeType.includes('gif')) return '.gif'
        if (mimeType.includes('mp4')) return '.mp4'
        if (mimeType.includes('mpeg')) return '.mp3'
        if (mimeType.includes('wav')) return '.wav'
        for (const candidate of [fallbackName, asset?.name].filter(Boolean)) {
          const match = String(candidate).match(/\.([a-zA-Z0-9]{1,8})(?:[?#].*)?$/)
          if (match) return `.${match[1].toLowerCase()}`
        }
        return ''
      }
      const getSafeUploadName = (asset, blob, fallbackName) => {
        const fallback = fallbackName || `asset_${Date.now()}`
        const extension = getUploadExtension(asset, blob, fallback)
        const rawBase = String(asset?.name || fallback)
          .replace(/\.[a-zA-Z0-9]{1,8}$/, '')
          .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
          .replace(/\s+/g, '_')
          .replace(/_+/g, '_')
          .replace(/^_+|_+$/g, '')
        const base = rawBase || String(fallback).replace(/\.[a-zA-Z0-9]{1,8}$/, '') || 'asset'
        return `${base.slice(0, 80)}${extension}`
      }
      const createFileFromJobAsset = async (asset, fallbackName) => {
        const assetUrl = await getJobAssetUrl(asset)
        if (!assetUrl) return null
        const resp = await fetch(assetUrl)
        if (!resp.ok) throw new Error(`Could not read asset ${asset.name || fallbackName}`)
        const blob = await resp.blob()
        return new File([blob], getSafeUploadName(asset, blob, fallbackName), {
          type: blob.type || asset.mimeType || 'application/octet-stream',
        })
      }
      const createFileFromPath = async (filePath, fallbackName, mimeType = 'application/octet-stream') => {
        if (!filePath || !window.electronAPI?.readFileAsBuffer) return null
        const result = await window.electronAPI.readFileAsBuffer(filePath)
        if (!result?.success || !result.data) {
          throw new Error(result?.error || `Could not read file ${fallbackName || filePath}`)
        }
        let filename = fallbackName || 'asset'
        if (!fallbackName && window.electronAPI?.pathBasename) {
          try {
            filename = await window.electronAPI.pathBasename(filePath)
          } catch (_) {
            filename = 'asset'
          }
        }
        return new File([result.data], filename, { type: mimeType })
      }
      const importedJobEntry = isImportedWorkflowId(job.workflowId) ? getImportedWorkflowEntry(job.workflowId) : null
      const outputPrefix = importedJobEntry ? (
        `${importedJobEntry.manifest?.outputType === 'image'
          ? 'image'
          : importedJobEntry.manifest?.outputType === 'audio'
            ? 'audio'
          : 'video'}/velorn_${outputToken}`
      ) : (
        isSingleVideoWorkflowId(job.workflowId) ||
        job.workflowId === 'ltx23-t2v' ||
        job.workflowId === 'wan22-t2v' ||
        job.workflowId === 'seedance2-t2v' ||
        job.workflowId === 'seedance2-mini-r2v' ||
        job.workflowId === 'seedance2-flf2v' ||
        job.workflowId === 'seedance2-r2v' ||
        job.workflowId === 'minimax-h3-r2v' ||
        job.workflowId === MINIMAX_H3_LIP_SYNC_WORKFLOW_ID ||
        job.workflowId === MINIMAX_H3_LOCAL_WORKFLOW_ID ||
        job.workflowId === TOPAZ_VIDEO_UPSCALE_WORKFLOW_ID
          ? `video/director_${outputToken}`
          : (
            job.workflowId === 'image-edit' ||
            job.workflowId === 'image-edit-model-product' ||
            job.workflowId === 'seedream-5-lite-image-edit' ||
            job.workflowId === 'z-image-turbo' ||
            job.workflowId === FLUX2_KLEIN_WORKFLOW_ID ||
            job.workflowId === 'ernie-image-turbo' ||
            job.workflowId === 'flux2-text-to-image' ||
            job.workflowId === 'nano-banana-2' ||
            job.workflowId === 'gpt-image-2-t2i' ||
            job.workflowId === 'gpt-image-2-edit' ||
            job.workflowId === GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID ||
            job.workflowId === 'grok-text-to-image' ||
            job.workflowId === 'nano-banana-pro' ||
            job.workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID ||
            job.workflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID ||
            job.workflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
          )
            ? `image/velorn_${outputToken}`
            : (
              job.workflowId === 'music-gen-yue2'
                ? `audio/velorn_music_${outputToken}`
                : job.workflowId === 'sonilo-v2m' || job.workflowId === ELEVENLABS_TTS_WORKFLOW_ID
                  ? `audio/velorn_${outputToken}`
                  : ''
            )
      )
      const peopleWizardPrefix = slugifyNameToken(job?.peopleWizard?.assetPrefix || '', { fallback: '', maxLength: 48 })
    const peopleWizardImagePrefix = peopleWizardPrefix ? `image/${peopleWizardPrefix}_${outputToken}` : ''
      const maybeFinalizePeopleWizardJob = async (jobRecord, currentImportedAssets) => {
        if (!jobRecord?.peopleWizard?.autoCreateAngleSheet) return currentImportedAssets
        if (!['multi-angles', 'multi-angles-scene'].includes(String(jobRecord.workflowId || '').trim())) return currentImportedAssets
        const resultAssetIds = (currentImportedAssets || []).map((asset) => asset?.id).filter(Boolean)
        if (resultAssetIds.length === 0) return currentImportedAssets
        const sheetAsset = await handleCreateAngleSheetForJob({
          ...jobRecord,
          resultAssetIds,
          resultAssets: currentImportedAssets,
        })
        if (!sheetAsset) return currentImportedAssets
        updateJob(jobRecord.id, { resultAssetIds: [sheetAsset.id] })
        return [sheetAsset]
      }

      if (job.promptId) {
        markPromptHandledByApp(job.promptId)
        updateJob(job.id, {
          status: 'running',
          progress: Math.max(Number(job.progress) || 0, 45),
          error: null,
        })
        addComfyLog('status', `Reconnected to prompt ${String(job.promptId).slice(0, 8)}…`)
        const result = await pollForResult(job.promptId, job.workflowId, (p) => {
          updateJob(job.id, (prev) => ({
            ...prev,
            progress: Math.max(prev.progress || 0, p)
          }))
        }, outputPrefix)

        if (result) {
          updateJob(job.id, { status: 'saving', progress: 95 })
          const saveResult = await saveGenerationResult(result, job.workflowId, job)
          importedAssets = saveResult?.importedAssets || []
          if (!saveResult?.didImportAny) {
            throw new Error('Generation returned a stale/duplicate output; job was not imported. Queue paused for safety.')
          }
          importedAssets = await maybeFinalizePeopleWizardJob(job, importedAssets)
          rememberLatestWorkflowPreview(job, importedAssets)
          updateJob(job.id, {
            status: 'done',
            progress: 100,
            restoredFromLedger: false,
            resultAssetIds: importedAssets.map((asset) => asset?.id).filter(Boolean),
            ...(job.workflowId === 'music-gen-yue2' ? {
              completion: importedAssets[0]?.generatedMusic?.completion || null,
              completionWarning: importedAssets[0]?.generatedMusic?.completion?.warning || null,
            } : {}),
          })
        } else {
          const msg = 'Generation finished but the output could not be detected'
          addComfyLog('error', msg)
          updateJob(job.id, {
            status: 'error',
            error: msg,
            progress: 0,
            restoredFromLedger: false,
          })
        }
        return
      }

      // Upload input media if needed
      if (job.needsImage) {
        let fileToUpload = null
        if (job.inputFromTimelineFrame) {
          fileToUpload = job.timelineFrameFile
          if (!fileToUpload) throw new Error('The reviewed timeline frame is no longer available. Stage and queue this shot again; another staged picture will not be substituted.')
        } else {
          const inputAsset = findJobAsset(job.inputAssetId, 'input')
          if (!inputAsset) {
            throw new Error('Input asset not found')
          }
          if (job.inputAssetType === 'video') {
            if (inputAsset.type !== 'video') throw new Error('Selected input must be a video')
            fileToUpload = await createFileFromJobAsset(inputAsset, `input_video_${Date.now()}.mp4`)
          } else if (inputAsset.type === 'video') {
            const inputUrl = await getJobAssetUrl(inputAsset)
            if (!inputUrl) throw new Error('Input video is not accessible')
            fileToUpload = await extractFrameAsFile(inputUrl, job.frameTime || 0, `frame_${Date.now()}.png`)
          } else if (inputAsset.type === 'image') {
            fileToUpload = await createFileFromJobAsset(inputAsset, `input_${Date.now()}.png`)
            try {
              const bitmap = await createImageBitmap(fileToUpload)
              inputPictureSize = { width: bitmap.width, height: bitmap.height }
              bitmap.close?.()
            } catch {
              inputPictureSize = null
            }
          }
          if (!fileToUpload) throw new Error('Unsupported input asset')
        }

        const uploadResult = await comfyui.uploadFile(fileToUpload)
        if (job.inputAssetType === 'video') {
          uploadedVideoFilename = uploadResult?.name || fileToUpload.name
        } else {
          uploadedFilename = uploadResult?.name || fileToUpload.name
        }
      }

      // Music-video-shot workflow needs the song audio uploaded once per job.
      // It lives on the job as musicAudioAssetId; we grab the asset, fetch it,
      // upload it to Comfy's input folder, and keep the returned filename so
      // the modifier can reference it on the LoadAudio node.
      let uploadedAudioFilename = null
      const isLipSyncShot = job.workflowId === MINIMAX_H3_LIP_SYNC_WORKFLOW_ID
      const isCloudH3MusicShot = isLipSyncShot || (job.workflowId === MINIMAX_H3_CLOUD_WORKFLOW_ID && Boolean(job.musicShot))
      const audioUploadAssetId = job.workflowId === MUSIC_VIDEO_SHOT_WORKFLOW_ID || job.workflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID || job.workflowId === MINIMAX_H3_LOCAL_WORKFLOW_ID || isCloudH3MusicShot
        ? job.musicAudioAssetId
        : (job.workflowId === 'ltx23-ia2v' || job.workflowId === 'ltx23-id-lora' || job.workflowId === SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID ? job.audioAssetId : null)
      if (audioUploadAssetId) {
        const audioAsset = findJobAsset(audioUploadAssetId, 'audio')
        if (!audioAsset) {
          throw new Error(job.workflowId === MUSIC_VIDEO_SHOT_WORKFLOW_ID || job.workflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
            ? 'Audio asset not found — re-select the song/voiceover in Director setup and rebuild the plan.'
            : 'Audio asset not found — re-select conditioning audio and queue again.')
        }
        // The cloud H3 node uses the whole file it is given, so it gets only this shot's part of the song.
        const shouldTrimMusicAudio = job.workflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID || isCloudH3MusicShot
        let cleanupPath = null
        try {
          let file = null
          if (shouldTrimMusicAudio) {
            if (!isElectron() || !window.electronAPI?.trimAudioSegment) {
              throw new Error('Shot audio trimming requires the Electron app.')
            }
            const sourcePath = await getJobAssetPath(audioAsset)
            if (!sourcePath) {
              throw new Error('Could not find the local song audio file to trim.')
            }
            const shotStart = Math.max(0, Number(job?.musicShot?.audioStart) || 0)
            const askedDuration = Math.max(0.25, Number(job.duration || job?.musicShot?.length || 0) || 0)
            const shotDuration = isLipSyncShot ? h3LipSyncSeconds(askedDuration) : isCloudH3MusicShot ? h3CloudSeconds(askedDuration) : askedDuration
            const trimResult = await window.electronAPI.trimAudioSegment({
              inputPath: sourcePath,
              startSeconds: shotStart,
              durationSeconds: shotDuration,
              outputName: `custom_music_${outputToken}_audio.wav`,
              timeoutMs: 90000,
            })
            if (!trimResult?.success || !trimResult.outputPath) {
              throw new Error(trimResult?.error || 'Could not trim shot audio.')
            }
            cleanupPath = trimResult.outputPath
            file = await createFileFromPath(trimResult.outputPath, `custom_music_${outputToken}_audio.wav`, 'audio/wav')
          } else {
            file = await createFileFromJobAsset(audioAsset, `audio_${Date.now()}.mp3`)
          }
          if (!file) throw new Error('Audio asset is not accessible')
          const uploadResult = await comfyui.uploadFile(file)
          uploadedAudioFilename = uploadResult?.name || file.name
        } catch (audioError) {
          throw new Error(`Failed to upload audio: ${audioError?.message || audioError}`)
        } finally {
          if (cleanupPath && window.electronAPI?.deleteFile) {
            window.electronAPI.deleteFile(cleanupPath).catch(() => {})
          }
        }
      }

      if (job.assetFieldIds && typeof job.assetFieldIds === 'object') {
        for (const [fieldId, assetId] of Object.entries(job.assetFieldIds)) {
          const asset = findJobAsset(assetId, fieldId)
          if (!asset) throw new Error(`Asset not found for ${fieldId}`)
          try {
            const fallbackName = `${fieldId}_${Date.now()}${asset.type === 'video' ? '.mp4' : asset.type === 'audio' ? '.mp3' : '.png'}`
            const file = await createFileFromJobAsset(asset, fallbackName)
            if (!file) throw new Error('Asset is not accessible')
            const uploadResult = await comfyui.uploadFile(file)
            assetFieldFilenames[fieldId] = uploadResult?.name || file.name
          } catch (assetError) {
            throw new Error(`Failed to upload ${fieldId}: ${assetError?.message || assetError}`)
          }
        }
      }

      // Upload optional reference images for workflows that support them
      const supportsReferenceImages = (
        job.workflowId === FLUX2_KLEIN_WORKFLOW_ID ||
        job.workflowId === 'image-edit' ||
        job.workflowId === 'image-edit-model-product' ||
        job.workflowId === 'seedream-5-lite-image-edit' ||
        job.workflowId === 'nano-banana-2' ||
        job.workflowId === 'nano-banana-pro' ||
        job.workflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
      )
      if (supportsReferenceImages && (job.referenceAssetId1 || job.referenceAssetId2)) {
        for (const [index, refId] of [job.referenceAssetId1, job.referenceAssetId2].entries()) {
          if (!refId) {
            referenceFilenames.push(null)
            continue
          }
          const refAsset = findJobAsset(refId, index === 0 ? 'reference1' : 'reference2')
          if (!refAsset || refAsset.type !== 'image') {
            referenceFilenames.push(null)
            continue
          }
          try {
            const file = await createFileFromJobAsset(refAsset, `ref_${Date.now()}.png`)
            if (!file) {
              referenceFilenames.push(null)
              continue
            }
            const uploadResult = await comfyui.uploadFile(file)
            referenceFilenames.push(uploadResult?.name || file.name)
          } catch (_) {
            referenceFilenames.push(null)
          }
        }
      }

      // Load workflow JSON
      updateJob(job.id, { status: 'configuring', progress: 20 })
      let workflowJson = null
      if (
        job.workflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
        || job.workflowId === CUSTOM_AD_KEYFRAME_WORKFLOW_ID
        || job.workflowId === CUSTOM_MUSIC_VIDEO_WORKFLOW_ID
        || job.workflowId === CUSTOM_GENERATE_IMAGE_WORKFLOW_ID
        || job.workflowId === CUSTOM_GENERATE_VIDEO_WORKFLOW_ID
      ) {
        const libraryId = String(job?.customWorkflow?.libraryId || '').trim()
        if (libraryId) {
          const converted = await convertCustomLibraryWorkflowToApi(libraryId)
          if (!converted?.success || !converted.apiWorkflow) {
            throw new Error(converted?.error || `Could not prepare saved workflow "${job?.customWorkflow?.name || libraryId}".`)
          }
          workflowJson = converted.apiWorkflow
        } else {
          try {
            workflowJson = JSON.parse(String(job?.customWorkflow?.jsonText || ''))
          } catch (error) {
            throw new Error(`Custom workflow JSON is invalid: ${error?.message || error}`)
          }
        }
      } else if (isImportedWorkflowId(job.workflowId)) {
        const importedEntry = getImportedWorkflowEntry(job.workflowId)
        const read = importedEntry?.workflowPath && window.electronAPI?.readFile
          ? await window.electronAPI.readFile(importedEntry.workflowPath, { encoding: 'utf8' })
          : null
        if (!read?.success || !read.data) {
          throw new Error(read?.error || 'Could not read the imported workflow file. Try re-importing the template.')
        }
        try {
          workflowJson = JSON.parse(read.data)
        } catch (error) {
          throw new Error(`Imported workflow file is corrupt: ${error?.message || error}. Re-import the template.`)
        }
      } else {
        const workflowPath = BUILTIN_WORKFLOW_PATHS[job.workflowId]
        if (!workflowPath) throw new Error('Unknown workflow: ' + job.workflowId)

        const resp = await fetch(workflowPath)
        if (!resp.ok) throw new Error(`Failed to load workflow file: ${workflowPath} (${resp.status})`)
        const workflowText = await resp.text()
        try {
          workflowJson = JSON.parse(workflowText)
        } catch {
          const snippet = workflowText.trim().slice(0, 120)
          throw new Error(
            `Workflow file is not valid JSON: ${workflowPath}. Response starts with: ${snippet || '(empty response)'}`
          )
        }
      }

      // Modify workflow based on type
      updateJob(job.id, { status: 'configuring', progress: 30 })
      const {
        modifyWAN22Workflow,
        modifyLTX23I2VWorkflow,
        modifyLTX23IA2VWorkflow,
        modifyLTX23IdLoraWorkflow,
        modifyMultipleAnglesWorkflow,
        modifyQwenImageEdit2509Workflow,
        modifyCustomKeyframeWorkflow,
        modifyCustomVideoWorkflow,
        modifyZImageTurboWorkflow,
        modifyNanoBanana2Workflow,
        modifyOpenAIGPTImage2Workflow,
        modifySeedance2Workflow,
        modifyMinimaxH3ReferenceWorkflow,
        modifySoniloVideoToMusicWorkflow,
        modifyGrokTextToImageWorkflow,
        modifySeedream5LiteImageEditWorkflow,
        modifyGrokVideoI2VWorkflow,
        modifyViduQ2I2VWorkflow,
        modifyKlingO3I2VWorkflow,
        modifyMusicWorkflow,
        modifyYue2MusicWorkflow,
        modifyMusicVideoShotWorkflow,
        modifyElevenLabsTextToSpeechWorkflow,
        modifyLocalApiWorkflow,
        modifyFrameInterpolationWorkflow,
        modifyTopazVideoUpscaleWorkflow,
      } = await import('../services/comfyui')

      let modifiedWorkflow = null
      switch (job.workflowId) {
        case 'wan22-i2v':
          modifiedWorkflow = modifyWAN22Workflow(workflowJson, {
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            frames: Math.round(job.duration * job.fps) + 1,
            fps: job.fps,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'video/Velorn_wan',
            qualityPreset: job.wanQualityPreset || 'balanced',
          })
          break
        case 'ltx23-i2v':
          // Log the exact positive prompt we hand to LTX (node 320:319) so it can
          // be inspected in the ComfyUI log panel. If prompt_enhance is ON, the
          // gemma-rewritten version is computed inside ComfyUI — see its PreviewAny node.
          addComfyLog('status', `LTX 2.3 prompt sent →\n${String(job.prompt || '').slice(0, 4000)}`)
          modifiedWorkflow = modifyLTX23I2VWorkflow(workflowJson, {
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            frames: Math.round(job.duration * job.fps) + 1,
            fps: job.fps,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'video/ltx23_i2v',
          })
          break
        case 'ltx23-ia2v':
        case SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID:
          modifiedWorkflow = modifyLTX23IA2VWorkflow(workflowJson, {
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            inputImage: uploadedFilename,
            inputAudio: uploadedAudioFilename,
            audioStartSeconds: job.audioStartSeconds || 0,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            fps: job.fps,
            seed: job.seed,
            filenamePrefix: outputPrefix || (job.workflowId === SHORT_FILM_DIALOGUE_VIDEO_WORKFLOW_ID ? 'video/short_film_dialogue_ltx23' : 'video/ltx23_ia2v'),
          })
          break
        case 'ltx23-id-lora':
          modifiedWorkflow = modifyLTX23IdLoraWorkflow(workflowJson, {
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            inputImage: uploadedFilename,
            inputAudio: uploadedAudioFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            fps: job.fps,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'video/ltx23_id_lora',
          })
          break
        case 'frame-interpolation':
          modifiedWorkflow = modifyFrameInterpolationWorkflow(workflowJson, {
            inputVideo: uploadedVideoFilename,
            interpolationMultiplier: job.interpolationMultiplier || 4,
            enableFpsMultiplier: job.enableFpsMultiplier,
            filenamePrefix: outputPrefix || 'video/frame_interpolation',
          })
          break
        case TOPAZ_VIDEO_UPSCALE_WORKFLOW_ID:
          modifiedWorkflow = modifyTopazVideoUpscaleWorkflow(workflowJson, {
            inputVideo: uploadedVideoFilename,
            filenamePrefix: outputPrefix || 'video/topaz_video_upscale',
          })
          break
        case MINIMAX_H3_LOCAL_WORKFLOW_ID:
          // Local MiniMax H3: the keyframe is the first frame and the shot's
          // part of the song (cut out inside the graph) drives the lips.
          modifiedWorkflow = modifyMinimaxH3LocalWorkflow(workflowJson, {
            prompt: job.prompt,
            keyframePrompt: job.musicShot?.referenceImagePrompt,
            inputImage: uploadedFilename,
            inputAudio: uploadedAudioFilename,
            audioStart: job.musicShot?.audioStart,
            duration: job.duration || job.musicShot?.length,
            // The video takes the shape of its own keyframe.
            ...h3SizeFromPicture(inputPictureSize, job.resolution),
            seed: job.seed,
            quality: job.videoQuality,
            filenamePrefix: outputPrefix || 'video/Velorn_h3',
          })
          break
        case MUSIC_VIDEO_SHOT_WORKFLOW_ID: {
          // Music-video shot: a single audio-conditioned LTX 2.3 render.
          // The audio has already been uploaded above (uploadedAudioFilename)
          // and the reference still was uploaded via the normal image path
          // (uploadedFilename).
          // The USE_VOCALS_ONLY switch flips on when the user selected a
          // mixed_track and the shot needs vocal alignment — we don't run
          // the vocal-extract preprocessing step yet (next session), so for
          // mixed_track we lean on the workflow's built-in vocal-only mode.
          const audioKind = String(job.musicAudioKind || 'vocal_stem')
          const shotNeedsVocalAlignment = Boolean(job.musicShot?.shotType
            && getMusicVideoShotTypeOption(job.musicShot.shotType)?.needsVocalAlignment)
          const useVocalsOnly = audioKind === 'mixed_track' && shotNeedsVocalAlignment
          modifiedWorkflow = modifyMusicVideoShotWorkflow(workflowJson, {
            shot: {
              ...job.musicShot,
              seed: job.seed,
            },
            inputImage: uploadedFilename,
            inputAudio: uploadedAudioFilename,
            useVocalsOnly,
            width: job.resolution?.width,
            height: job.resolution?.height,
            fps: job.fps,
            negativePrompt: job.negativePrompt,
            filenamePrefix: outputPrefix || 'video/music_shot',
          })
          break
        }
        case CUSTOM_MUSIC_VIDEO_WORKFLOW_ID:
          modifiedWorkflow = modifyCustomVideoWorkflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            inputAudio: uploadedAudioFilename,
            seed: job.seed,
            ...h3SizeFromPicture(inputPictureSize, job.resolution),
            fps: job.fps,
            duration: job.duration,
            filenamePrefix: outputPrefix || 'video/custom_music',
          })
          break
        case CUSTOM_GENERATE_VIDEO_WORKFLOW_ID:
          modifiedWorkflow = modifyCustomVideoWorkflow(workflowJson, {
            requireInputImage: Boolean(
              job?.customWorkflow?.agentControlled
              && job?.customWorkflow?.requiresInputImage
            ),
            prompt: job.prompt,
            inputImage: assetFieldFilenames.image
              || assetFieldFilenames.inputImage
              || assetFieldFilenames.customInputImage
              || uploadedFilename
              || '',
            inputAudio: assetFieldFilenames.audio
              || assetFieldFilenames.customAudioAsset
              || uploadedAudioFilename
              || '',
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            fps: job.fps,
            duration: job.duration,
            filenamePrefix: outputPrefix || 'video/custom_generate',
          })
          break
        case 'kling-o3-i2v':
          modifiedWorkflow = modifyKlingO3I2VWorkflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            frames: Math.round(job.duration * job.fps) + 1,
            fps: job.fps,
            seed: job.seed,
            generateAudio: false,
            filenamePrefix: outputPrefix || 'video/kling_o3_i2v',
          })
          break
        case 'grok-video-i2v':
          modifiedWorkflow = modifyGrokVideoI2VWorkflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'video/grok_video_i2v',
          })
          break
        case 'vidu-q2-i2v':
          modifiedWorkflow = modifyViduQ2I2VWorkflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'video/vidu_q2_i2v',
          })
          break
        case 'seedance2-t2v':
        case 'seedance2-mini-t2v':
        case 'seedance2-mini-r2v':
        case 'seedance2-flf2v':
        case 'seedance2-r2v': {
          const seedanceAssetFilenames = { ...assetFieldFilenames }
          if (job.workflowId === SEEDANCE_UGC_VIDEO_WORKFLOW_ID && uploadedFilename) {
            seedanceAssetFilenames.referenceImage1 = uploadedFilename
          }
          modifiedWorkflow = modifySeedance2Workflow(workflowJson, {
            prompt: job.prompt,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            seed: job.seed,
            assetFilenames: seedanceAssetFilenames,
            generateAudio: job.generateAudio !== undefined ? Boolean(job.generateAudio) : true,
            filenamePrefix: outputPrefix || `video/${job.workflowId}`,
          })
          break
        }
        case MINIMAX_H3_LIP_SYNC_WORKFLOW_ID:
          // Cloud lip sync: the keyframe sings this shot's part of the song.
          modifiedWorkflow = modifyMinimaxH3LipSyncWorkflow(workflowJson, {
            inputImage: uploadedFilename,
            inputAudio: uploadedAudioFilename,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'video/Velorn_h3_lip_sync',
          })
          break
        case 'minimax-h3-r2v': {
          if (job.musicShot) {
            // A music video shot: the keyframe and this shot's part of the song.
            modifiedWorkflow = modifyMinimaxH3CloudWorkflow(workflowJson, {
              prompt: job.prompt,
              keyframePrompt: job.musicShot?.referenceImagePrompt,
              inputImage: uploadedFilename,
              inputAudio: uploadedAudioFilename,
              duration: job.duration || job.musicShot?.length,
              width: job.resolution?.width,
              height: job.resolution?.height,
              seed: job.seed,
              level: job.videoQuality,
              filenamePrefix: outputPrefix || 'video/Velorn_h3_cloud',
            })
            break
          }
          modifiedWorkflow = modifyMinimaxH3ReferenceWorkflow(workflowJson, {
            prompt: job.prompt,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            seed: job.seed,
            assetFilenames: assetFieldFilenames,
            filenamePrefix: outputPrefix || `video/${job.workflowId}`,
          })
          break
        }
        case 'multi-angles':
        case 'multi-angles-scene':
          modifiedWorkflow = modifyMultipleAnglesWorkflow(workflowJson, {
            inputImage: uploadedFilename,
            seed: job.seed,
          })
          break
        case 'image-edit':
        case 'image-edit-model-product':
          modifiedWorkflow = modifyQwenImageEdit2509Workflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            referenceImages: referenceFilenames,
            filenamePrefix: outputPrefix || 'image/Velorn_edit',
          })
          break
        case CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID:
        case CUSTOM_AD_KEYFRAME_WORKFLOW_ID: {
          // A workflow with a VELORN_PLACE_IMAGE node gets the shot's place
          // there, and its two reference inputs carry people only.
          const hasPlaceInput = Boolean(validateCustomKeyframeWorkflow(workflowJson, {
            requireInputImage: false,
            requirePrompt: false,
          })?.endpoints?.placeImage)
          const placeSplit = splitPlaceFromReferences({
            referenceIds: [job.referenceAssetId1, job.referenceAssetId2],
            referenceFilenames,
            placeAssetId: job.placeAssetId,
            hasPlaceInput,
          })
          let placeFilename = ''
          if (placeSplit.sendPlace) {
            const placeAsset = findJobAsset(job.placeAssetId, 'place')
            if (placeAsset?.type === 'image') {
              try {
                const placeFile = await createFileFromJobAsset(placeAsset, `place_${Date.now()}.png`)
                const uploaded = placeFile ? await comfyui.uploadFile(placeFile) : null
                placeFilename = uploaded?.name || placeFile?.name || ''
              } catch (_) {
                placeFilename = ''
              }
            }
          }
          modifiedWorkflow = modifyCustomKeyframeWorkflow(workflowJson, {
            requireInputImage: job.workflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID
              ? job?.customWorkflow?.requiresInputImage !== false
              : false,
            prompt: job.prompt,
            inputImage: uploadedFilename,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            // If the place could not be sent, the pictures stay as they were.
            referenceImages: placeFilename ? placeSplit.referenceFilenames : referenceFilenames,
            placeImage: placeFilename,
            filenamePrefix: outputPrefix || 'image/custom_keyframe',
          })
          // A picture input this shot does not use is switched off for this
          // run, so an old picture saved in the workflow cannot leak in.
          if (job.workflowId === CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID) {
            try {
              const sentPeople = placeFilename ? placeSplit.referenceFilenames : referenceFilenames
              const found = validateCustomKeyframeWorkflow(modifiedWorkflow, {
                requireInputImage: false,
                requirePrompt: false,
              })?.endpoints || {}
              const unusedInputs = [
                !uploadedFilename && found.inputImage?.nodeId,
                !sentPeople[0] && found.referenceImage1?.nodeId,
                !sentPeople[1] && found.referenceImage2?.nodeId,
                !placeFilename && found.placeImage?.nodeId,
              ].filter(Boolean)
              if (unusedInputs.length > 0) {
                const switched = switchOffUnusedPictureInputs(
                  modifiedWorkflow,
                  unusedInputs,
                  await comfyui.getObjectInfoCached(),
                  [found.outputImage?.nodeId].filter(Boolean),
                )
                modifiedWorkflow = switched.workflow
              }
            } catch (_) {
              // Could not ask ComfyUI about its nodes: run the workflow as built.
            }
          }
          break
        }
        case CUSTOM_GENERATE_IMAGE_WORKFLOW_ID:
          if (job?.customWorkflow?.agentControlled) {
            modifiedWorkflow = modifyCustomKeyframeWorkflow(workflowJson, {
              requireInputImage: Boolean(job?.customWorkflow?.requiresInputImage),
              requirePrompt: true,
              prompt: job.prompt,
              inputImage: assetFieldFilenames.image
                || assetFieldFilenames.inputImage
                || assetFieldFilenames.customInputImage
                || uploadedFilename
                || '',
              seed: job.seed,
              width: job.resolution?.width,
              height: job.resolution?.height,
              referenceImages: [
                assetFieldFilenames.referenceImage1,
                assetFieldFilenames.referenceImage2,
              ].filter(Boolean),
              filenamePrefix: outputPrefix || 'image/custom_generate',
            })
          } else {
            modifiedWorkflow = modifyCustomKeyframeWorkflow(workflowJson, {
              requireInputImage: false,
              requirePrompt: false,
              validateOptionalEndpoints: false,
              prompt: '',
              inputImage: assetFieldFilenames.customInputImage || uploadedFilename || '',
              seed: null,
              width: null,
              height: null,
              filenamePrefix: outputPrefix || 'image/custom_generate',
            })
          }
          break
        case FLUX2_KLEIN_WORKFLOW_ID:
          modifiedWorkflow = modifyFlux2KleinWorkflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            referenceImages: referenceFilenames,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/Velorn_klein',
          })
          break
        case 'z-image-turbo':
          modifiedWorkflow = modifyZImageTurboWorkflow(workflowJson, {
            prompt: job.prompt,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/z_image_turbo',
          })
          break
        case 'ernie-image-turbo':
        case 'flux2-text-to-image':
        case 'ltx23-t2v':
        case 'wan22-t2v':
          modifiedWorkflow = modifyLocalApiWorkflow(workflowJson, {
            prompt: job.prompt,
            negativePrompt: job.negativePrompt,
            width: job.resolution?.width,
            height: job.resolution?.height,
            duration: job.duration,
            fps: job.fps,
            seed: job.seed,
            filenamePrefix: outputPrefix || `${job.category === 'video' ? 'video' : 'image'}/${job.workflowId}`,
          })
          break
        case 'nano-banana-2':
        case 'nano-banana-pro': { // legacy id support
          const nanoReferenceImages = [
            uploadedFilename,
            assetFieldFilenames.referenceImage1,
            assetFieldFilenames.referenceImage2,
          ].map((name) => String(name || '').trim()).filter(Boolean)
          modifiedWorkflow = modifyNanoBanana2Workflow(workflowJson, {
            prompt: job.prompt,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            referenceImages: nanoReferenceImages.length > 0 ? nanoReferenceImages : referenceFilenames,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/nano_banana_2',
          })
          break
        }
        case 'gpt-image-2-t2i':
          modifiedWorkflow = modifyOpenAIGPTImage2Workflow(workflowJson, {
            prompt: job.prompt,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/gpt_image_2',
          })
          break
        case 'gpt-image-2-edit':
          modifiedWorkflow = modifyOpenAIGPTImage2Workflow(workflowJson, {
            prompt: job.prompt,
            inputImage: uploadedFilename,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/gpt_image_2_edit',
          })
          break
        case GPT_IMAGE_2_UGC_KEYFRAME_WORKFLOW_ID:
          modifiedWorkflow = modifyOpenAIGPTImage2Workflow(workflowJson, {
            prompt: [
              'Use the provided reference images as separate UGC anchors. When present, the order is: creator/talent, product, environment.',
              'Preserve the creator identity and wardrobe, keep the product shape and general label placement believable, and borrow the environment lighting, room, surfaces, and color mood.',
              'Create one clean vertical social-media keyframe. No text overlays, no subtitles, no extra people, no duplicate products, no warped hands, and no unreadable fake ad text.',
              job.prompt,
            ].filter(Boolean).join('\n\n'),
            referenceImages: [
              assetFieldFilenames.referenceImage1,
              assetFieldFilenames.referenceImage2,
              assetFieldFilenames.referenceImage3,
            ],
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            quality: 'medium',
            useCustomSize: true,
            minimumCustomSize: true,
            filenamePrefix: outputPrefix || 'image/gpt_image_2_ugc_keyframe',
          })
          break
        case 'grok-text-to-image':
          modifiedWorkflow = modifyGrokTextToImageWorkflow(workflowJson, {
            prompt: job.prompt,
            seed: job.seed,
            width: job.resolution?.width,
            height: job.resolution?.height,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/grok_text_to_image',
          })
          break
        case 'seedream-5-lite-image-edit':
          modifiedWorkflow = modifySeedream5LiteImageEditWorkflow(workflowJson, {
            prompt: job.prompt,
            seed: job.seed,
            inputImage: uploadedFilename,
            width: job.resolution?.width,
            height: job.resolution?.height,
            referenceImages: referenceFilenames,
            filenamePrefix: peopleWizardImagePrefix || outputPrefix || 'image/seedream_5_lite',
          })
          break
        case 'sonilo-v2m':
          modifiedWorkflow = modifySoniloVideoToMusicWorkflow(workflowJson, {
            prompt: job.prompt,
            inputVideo: uploadedVideoFilename,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'audio/sonilo',
          })
          break
        case 'music-gen':
          modifiedWorkflow = modifyMusicWorkflow(workflowJson, {
            tags: job.musicTags,
            lyrics: job.lyrics,
            duration: job.musicDuration,
            bpm: job.bpm,
            seed: job.seed,
            keyscale: job.keyscale,
          })
          break
        case 'music-gen-yue2':
          modifiedWorkflow = modifyYue2MusicWorkflow(workflowJson, {
            tags: job.musicTags,
            lyrics: job.lyrics,
            duration: job.musicDuration,
            lengthMode: job.musicLengthMode,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'audio/velorn_music_yue2',
          })
          break
        case ELEVENLABS_TTS_WORKFLOW_ID:
          modifiedWorkflow = modifyElevenLabsTextToSpeechWorkflow(workflowJson, {
            ...(job.elevenLabsTts || {}),
            text: job.elevenLabsTts?.text || job.prompt,
            voice: job.elevenLabsTts?.voice || job.shortFilm?.voicePreset,
            seed: job.seed,
            filenamePrefix: outputPrefix || 'audio/short_film_voice',
          })
          break
        default:
          if (importedJobEntry?.bindings) {
            if (importedJobEntry.source?.format === 'api') workflowJson = validateApiWorkflow(workflowJson)
            modifiedWorkflow = applyImportedWorkflowBindings(workflowJson, importedJobEntry.bindings, {
              prompt: job.prompt,
              negativePrompt: job.negativePrompt,
              seed: job.seed,
              inputImage: uploadedFilename,
              inputVideo: uploadedVideoFilename,
              assetFieldFilenames,
              templateParameters: job.templateParameters,
              filenamePrefix: outputPrefix,
            })
            if (importedJobEntry.source?.format === 'api') modifiedWorkflow = validateApiWorkflow(modifiedWorkflow)
            break
          }
          if (importedJobEntry) {
            throw new Error('This imported template predates field bindings. Re-import it from the ComfyUI tab.')
          }
          throw new Error('Unhandled workflow: ' + job.workflowId)
      }

      updateJob(job.id, { status: 'queuing', progress: 40 })
      // Pictures or videos from a person's own workflow that are waiting behind this one
      // can be approved together if the workflow is a paid one.
      const waitingLikeThis = [CUSTOM_MUSIC_KEYFRAME_WORKFLOW_ID, CUSTOM_MUSIC_VIDEO_WORKFLOW_ID].includes(job.workflowId)
        ? (queueRef.current || []).filter((other) => other?.id !== job.id
          && other?.workflowId === job.workflowId && other?.status === 'queued'
          && other?.customWorkflow?.jsonText === job?.customWorkflow?.jsonText).length
        : 0
      const promptId = await comfyui.queuePrompt(modifiedWorkflow, { batchCount: waitingLikeThis + 1 })
      if (!promptId) throw new Error('Failed to queue prompt')

      // Claim this prompt ID so the ComfyUI-tab auto-import bridge
      // doesn't also try to import the same outputs into
      // `Imported from ComfyUI/` (we're already importing them into
      // `Generated/` via saveGenerationResult below).
      markPromptHandledByApp(promptId)

      updateJob(job.id, { status: 'running', progress: 45, promptId })

      // Poll for completion
      const result = await pollForResult(promptId, job.workflowId, (p) => {
        updateJob(job.id, (prev) => ({
          ...prev,
          progress: Math.max(prev.progress || 0, p)
        }))
      }, outputPrefix)

      // Save result to assets
      if (result) {
        updateJob(job.id, { status: 'saving', progress: 95 })
        const saveResult = await saveGenerationResult(result, job.workflowId, job)
        importedAssets = saveResult?.importedAssets || []
        if (!saveResult?.didImportAny) {
          throw new Error('Generation returned a stale/duplicate output; job was not imported. Queue paused for safety.')
        }
        importedAssets = await maybeFinalizePeopleWizardJob(job, importedAssets)
        rememberLatestWorkflowPreview(job, importedAssets)
        updateJob(job.id, {
          status: 'done',
          progress: 100,
          resultAssetIds: importedAssets.map((asset) => asset?.id).filter(Boolean),
          ...(job.workflowId === 'music-gen-yue2' ? {
            completion: importedAssets[0]?.generatedMusic?.completion || null,
            completionWarning: importedAssets[0]?.generatedMusic?.completion?.warning || null,
          } : {}),
        })
      } else {
        const msg = 'Generation finished but the output could not be detected'
        addComfyLog('error', msg)
        updateJob(job.id, {
          status: 'error',
          error: msg,
          progress: 0
        })
      }
    } catch (err) {
      const msg = err?.message || 'Generation failed'
      addComfyLog('error', msg)
      if (String(err?.code || '').startsWith('GENERATION_SPENDING_')) {
        // A refusal/unknown submission is not an invitation to keep prompting
        // for the next paid take. Leave the rest of this batch for user review.
        queuePausedRef.current = true
        setGenerationQueue(previous => previous.map(item => item.status === 'queued' ? { ...item, status: 'paused' } : item))
        addComfyLog('warning', 'Generation queue paused after the spending safeguard stopped a submission. Review Generation spending in Assistant settings before resuming; inspect ComfyUI history if the result was uncertain.')
      }
      updateJob(job.id, {
        status: 'error',
        error: msg,
        progress: 0
      })
    } finally {
      await finalizeStoryboardPdfBatchForJob(job, importedAssets)
    }
  }, [assets, currentProjectHandle, updateJob, saveGenerationResult, pollForResult, addComfyLog, finalizeStoryboardPdfBatchForJob, rememberLatestWorkflowPreview])

  const processQueue = useCallback(async () => {
    if (processingRef.current) return
    if (queuePausedRef.current) return
    if (!isConnected) return
    const nextJob = queueRef.current.find((job) => (
      job.status === 'queued' && !startedJobIdsRef.current.has(job.id)
    ))
    if (!nextJob) return

    startedJobIdsRef.current.add(nextJob.id)
    processingRef.current = true
    setActiveJobId(nextJob.id)

    const jobStartTime = Date.now()
    await runJob(nextJob)
    const jobElapsed = Date.now() - jobStartTime

    processingRef.current = false
    setActiveJobId(null)

    const finishedJob = queueRef.current.find(j => j.id === nextJob.id)
    if (!finishedJob || finishedJob.status === 'queued') {
      const desyncMsg = 'Queue state desynced; blocked repeated execution for this job.'
      addComfyLog('error', `${desyncMsg} (${String(nextJob.id).slice(0, 12)}…)`)
      updateJob(nextJob.id, {
        status: 'error',
        error: desyncMsg,
        progress: 0,
      })
    }
    const didFail = finishedJob?.status === 'error' || finishedJob?.status === 'queued'

    if (didFail && jobElapsed < RAPID_FAIL_THRESHOLD_MS) {
      consecutiveRapidFailsRef.current += 1
    } else {
      consecutiveRapidFailsRef.current = 0
    }

    if (consecutiveRapidFailsRef.current >= MAX_CONSECUTIVE_RAPID_FAILS) {
      queuePausedRef.current = true
      consecutiveRapidFailsRef.current = 0
      const remaining = queueRef.current.filter(j => j.status === 'queued').length
      addComfyLog('error', `Queue auto-paused: ${MAX_CONSECUTIVE_RAPID_FAILS} jobs failed rapidly in a row (${remaining} jobs still queued). Check ComfyUI, then use Clear Queue or resume.`)
      setGenerationQueue(prev => prev.map(j =>
        j.status === 'queued' ? { ...j, status: 'paused' } : j
      ))
      return
    }

    const remaining = queueRef.current.find(j => j.status === 'queued')
    if (!remaining) return

    const timeSinceFinish = Date.now() - jobStartTime
    const delay = Math.max(MIN_JOB_INTERVAL_MS - timeSinceFinish, 0)
    setTimeout(() => {
      processQueue()
    }, delay)
  }, [runJob, addComfyLog, updateJob, isConnected])

  useEffect(() => {
    processQueue()
  }, [generationQueue, processQueue, isConnected])

  const randomizeSeed = () => setSeed(Math.floor(Math.random() * 1000000000))

  // Determine if input column should show
  const showInputColumn = generationMode === 'single' && (
    assetInputSlots.length > 0 ||
    (selectedWorkflowManifest?.needsImage ?? currentWorkflow?.needsImage)
  )
  const inputAssetFilterType = activeAssetSlot?.assetType || selectedWorkflowManifest?.inputAssetType || (showInputColumn ? 'image' : null)
  const selectedPreviewWorkflowId = selectedWorkflowManifest?.workflowId || workflowId
  const workflowPreviewAssets = latestWorkflowPreview?.workflowId === selectedPreviewWorkflowId
    ? (latestWorkflowPreview.assets || (latestWorkflowPreview.asset ? [latestWorkflowPreview.asset] : []))
    : []
  const workflowPreviewAssetIndex = latestWorkflowPreview?.workflowId === selectedPreviewWorkflowId
    ? Math.max(0, Math.min(Number(latestWorkflowPreview.index) || 0, Math.max(0, workflowPreviewAssets.length - 1)))
    : 0
  const workflowPreviewAsset = workflowPreviewAssets.length > 0
    ? workflowPreviewAssets[workflowPreviewAssetIndex]
    : null

  const workflowDetailValues = {
    previewAsset: workflowPreviewAsset,
    previewAssets: workflowPreviewAssets,
    previewAssetIndex: workflowPreviewAssetIndex,
    selectedAsset,
    audioAsset: selectedAudioAsset,
    conditioningAudio,
    ...selectedAssetFields,
    ...templateParameterValues,
    prompt,
    musicTags,
    lyrics,
    duration,
    musicDuration: workflowId === 'music-gen-yue2' ? yue2CustomDuration : musicDuration,
    musicLengthMode,
    resolution,
    imageResolution,
    fps,
    interpolationMultiplier,
    enableFpsMultiplier,
    seed,
    customWorkflows: {
      image: {
        ...customGenerateImageWorkflow,
        validation: customGenerateImageValidation,
        bridge: {
          ...yoloMusicCustomKeyframeBridgeStatus,
          busy: yoloMusicCustomKeyframeBridgeBusy,
        },
      },
      video: {
        ...customGenerateVideoWorkflow,
        validation: customGenerateVideoValidation,
        bridge: {
          ...yoloMusicCustomKeyframeBridgeStatus,
          busy: yoloMusicCustomKeyframeBridgeBusy,
        },
      },
    },
  }

  const workflowDetailActions = {
    onGenerate: handleGenerate,
    onOpenApiKeyDialog: () => setApiKeyDialogOpen(true),
    onPreviewAssetIndexChange: (nextIndex) => {
      setLatestWorkflowPreview((prev) => {
        if (!prev || prev.workflowId !== selectedPreviewWorkflowId) return prev
        const assetsForPreview = prev.assets || (prev.asset ? [prev.asset] : [])
        if (assetsForPreview.length === 0) return prev
        const clampedIndex = Math.max(0, Math.min(Number(nextIndex) || 0, assetsForPreview.length - 1))
        return {
          ...prev,
          asset: assetsForPreview[clampedIndex],
          index: clampedIndex,
        }
      })
    },
    onSelectAsset: (asset) => {
      setSelectedAsset(asset)
      setSelectedAssetId(asset?.id || null)
    },
    onSelectAssetField: (fieldId, asset) => {
      if (fieldId === 'audioAsset') {
        setSelectedAudioAsset(asset)
        setSelectedAudioAssetId(asset?.id || null)
        return
      }
      setSelectedAssetFields((prev) => ({ ...prev, [fieldId]: asset || null }))
      setSelectedAssetFieldIds((prev) => {
        const next = { ...(prev || {}) }
        if (asset?.id) {
          next[fieldId] = asset.id
        } else {
          delete next[fieldId]
        }
        return next
      })
    },
    onOpenCustomWorkflow: handleOpenCustomGenerateWorkflowInComfyUi,
    onImportCustomWorkflow: handleImportCustomGenerateWorkflow,
    onClearCustomWorkflow: handleClearCustomGenerateWorkflow,
    onInstallCustomBridge: handleInstallYoloMusicCustomKeyframeBridge,
    onCheckCustomBridge: handleCheckYoloMusicCustomKeyframeBridge,
    randomizeSeed,
    setValue: (key, value) => {
      switch (key) {
        case 'prompt':
          setPrompt(value)
          break
        case 'musicTags':
          setMusicTags(value)
          break
        case 'lyrics':
          setLyrics(value)
          break
        case 'duration':
          setDuration(value)
          break
        case 'musicDuration':
          if (workflowId === 'music-gen-yue2') setYue2CustomDuration(value)
          else setMusicDuration(value)
          break
        case 'musicLengthMode':
          setMusicLengthMode(value)
          break
        case 'resolution':
          setResolution(value)
          break
        case 'imageResolution':
          setImageResolution(value)
          break
        case 'fps':
          setFps(value)
          break
        case 'interpolationMultiplier':
          setInterpolationMultiplier(value)
          break
        case 'enableFpsMultiplier':
          setEnableFpsMultiplier(Boolean(value))
          break
        case 'seed':
          setSeed(value)
          break
        default:
          if ((selectedWorkflowManifest?.fields || []).some((field) => field?.id === key && field?.templateParameter)) {
            setTemplateParameterValues((prev) => ({ ...(prev || {}), [key]: value }))
          }
          break
      }
    },
  }

  // ============================================
  // Render
  // ============================================
  const queuedJobCount = generationQueue.filter((job) => job.status === 'queued').length
  const showLauncherBanner = showComfyGatingBanner

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-sf-dark-950">
      <p className="m-0 border-b border-sf-dark-700 px-4 py-1.5 text-xs text-sf-text-muted">Requires local ComfyUI; API-node workflows may use paid services.</p>
      {showLauncherBanner && (
        <div className="px-4 py-2.5 border-b border-sky-500/30 bg-sky-500/10 flex items-center gap-3">
          <Loader2 className={`w-4 h-4 text-sky-300 ${launcherIsBooting || launcherWaitingForExternal ? 'animate-spin' : ''}`} />
          <div className="flex-1 min-w-0 text-[12px] text-sky-100">
            {launcherIsBooting && (
              <>
                <span className="font-semibold">ComfyUI is starting…</span>{' '}
                <span className="text-sky-200/85">Your generations will dispatch automatically the moment it's ready.</span>
                {queuedJobCount > 0 && (
                  <span className="ml-2 text-sky-200/85">{queuedJobCount} job{queuedJobCount === 1 ? '' : 's'} queued.</span>
                )}
              </>
            )}
            {launcherWaitingForExternal && (
              <>
                <span className="font-semibold">Waiting on ComfyUI…</span>{' '}
                <span className="text-sky-200/85">Detected at {launcherState?.httpBase || 'localhost'}, but it isn't responding yet.</span>
              </>
            )}
            {!launcherIsBooting && !launcherWaitingForExternal && launcherCanAutoStart && (
              <>
                <span className="font-semibold">ComfyUI is offline.</span>{' '}
                <span className="text-sky-200/85">Hit Start (or just queue a job) and Velorn will boot it for you.</span>
              </>
            )}
          </div>
          {launcherCanAutoStart && !launcherIsBooting && (
            <button
              type="button"
              onClick={() => { void startComfyLauncher() }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-white transition-colors"
            >
              Start ComfyUI
            </button>
          )}
        </div>
      )}
      {/* Header */}
      <div className="h-12 flex items-center justify-between px-4 border-b border-sf-dark-700">
        <div className="flex items-center gap-3">
          {/* The tab is "Director" and opens straight into it, so there is no
              mode switch. The single-workflow view ('single') is hidden, not
              deleted: "Extend with AI" / "Starting keyframe for AI" in the
              editor and the agent's prepare-generation tools still open it,
              and this button is the way back. */}
          {generationMode === 'single' && (
            <button
              type="button"
              onClick={() => {
                setGenerationMode('yolo')
                setWorkflowDetailOpen(false)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sf-dark-700 bg-sf-dark-800 px-3 py-1.5 text-xs text-sf-text-secondary transition-colors hover:text-sf-text-primary"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {t('generate.mode.backToDirector', undefined, 'Back to Director')}
            </button>
          )}
        </div>

        {/* Connection status */}
        <div className="flex items-center gap-2">
          {activeCount > 0 && <span className="text-[10px] text-sf-text-muted">Running: {activeCount}</span>}
          {queuedCount > 0 && <span className="text-[10px] text-sf-text-muted">Queued: {queuedCount}</span>}
          {queueCount > 0 && <span className="text-[10px] text-sf-text-muted">ComfyUI Queue: {queueCount}</span>}
          <div className={`w-2 h-2 rounded-full ${isConnected ? (wsConnected ? 'bg-green-500' : 'bg-yellow-500') : 'bg-red-500'}`} title={isConnected ? (wsConnected ? 'Connected (WebSocket)' : 'Connected (HTTP)') : 'Disconnected'} />
          <span className="text-[10px] text-sf-text-muted">{isConnected ? 'ComfyUI' : 'Offline'}</span>
        </div>
      </div>

      {/* Main 3-column layout */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left: Input browser (conditional) */}
        {showInputColumn && (
          <div className="w-72 flex-shrink-0 border-r border-sf-dark-700 bg-sf-dark-900">
            <AssetInputBrowser
              selectedAsset={selectedAsset}
              onSelectAsset={(asset) => {
                setSelectedAsset(asset)
                setSelectedAssetId(asset?.id || null)
              }}
              filterType={inputAssetFilterType}
              frameTime={frameTime}
              onFrameTimeChange={setFrameTime}
              assetSlots={assetInputSlots}
              activeSlotId={activeAssetSlot?.id || 'asset'}
              onActiveSlotChange={setActiveAssetSlotId}
              selectedAssetFields={selectedAssetFields}
              onSelectAssetField={(fieldId, asset) => {
                setSelectedAssetFields((prev) => ({ ...prev, [fieldId]: asset || null }))
                setSelectedAssetFieldIds((prev) => {
                  const next = { ...(prev || {}) }
                  if (asset?.id) {
                    next[fieldId] = asset.id
                  } else {
                    delete next[fieldId]
                  }
                  return next
                })
              }}
            />
          </div>
        )}

        {/* Center: Settings - extra left padding in yolo mode when sidebar visible to center content with header tabs */}
        <div className={`flex-1 min-w-0 overflow-auto px-5 py-4 ${generationMode === 'yolo' && !rightSidebarCollapsed ? 'pl-40' : ''}`}>
          <div className={`mx-auto w-full space-y-4 ${generationMode === 'yolo' ? 'max-w-6xl' : 'max-w-5xl'}`}>
            {/* Timeline frame from editor (Extend with AI / Starting keyframe for AI) */}
            {frameForAI && generationMode === 'single' && (
              <div className="p-3 rounded-lg border border-sf-accent/40 bg-sf-accent/5">
                <div className="flex items-start gap-3">
                  <div className="w-24 h-14 flex-shrink-0 rounded overflow-hidden bg-sf-dark-800 border border-sf-dark-600">
                    <img src={frameForAI.blobUrl} alt="Timeline frame" className="w-full h-full object-contain" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-sf-text-primary">
                      {frameForAI.mode === 'extend' ? 'Extend with AI' : 'Starting keyframe for AI'}
                    </div>
                    <div className="text-[10px] text-sf-text-muted mt-0.5">
                      Frame from timeline at playhead. Choose any video workflow below, then enter a prompt and generate.
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={clearFrameForAI}
                        className="px-2 py-1 rounded text-[10px] bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary transition-colors"
                      >
                        Clear timeline frame
                      </button>
                    </div>
                  </div>

                </div>
              </div>
            )}

            {generationMode === 'single' && (
              <>
                {!workflowDetailOpen ? (
                  workflowRoute === 'templates' && selectedComfyTemplate ? (
                    <TemplateDetail
                      template={selectedComfyTemplate}
                      onBack={() => setSelectedComfyTemplate(null)}
                      isConnected={isConnected}
                    />
                  ) : (
                    <WorkflowBrowser
                      workflows={visibleWorkflowManifests}
                      selectedWorkflowId={selectedWorkflowManifest?.id || workflowId}
                      route={workflowRoute}
                      onRouteChange={handleWorkflowRouteChange}
                      onSelectWorkflow={handleWorkflowManifestSelect}
                      onSelectTemplate={setSelectedComfyTemplate}
                      selectedTemplateName={selectedComfyTemplate?.name || ''}
                    />
                  )
                ) : (
                  <WorkflowDetail
                    workflow={selectedWorkflowManifest}
                    values={workflowDetailValues}
                    actions={workflowDetailActions}
                    setup={workflowSetupFlow}
                    disabled={isGenerateDisabled}
                    disabledReason={formError || (customGenerateNeedsSetup ? customGenerateDisabledReason : '')}
                    onBack={() => setWorkflowDetailOpen(false)}
                  />
                )}
              </>
            )}

            {generationMode === 'single' && false && (
              <>
                {/* Workflow selector */}
                <div>
                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Workflow</label>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {['lite', 'standard', 'pro', 'cloud'].map((tierId) => {
                        const tierMeta = HARDWARE_TIERS[tierId]
                        if (!tierMeta) return null
                        return (
                          <span key={tierId} className={`px-1.5 py-0.5 rounded border text-[9px] ${tierMeta.badgeClass}`}>
                            {tierMeta.shortLabel}
                          </span>
                        )
                      })}
                    </div>
                  </div>
                  <div className="mt-1 text-[9px] text-sf-text-muted">
                    <span
                      className="underline decoration-dotted cursor-help"
                      title="Quick guide: Lite is usually 6-8GB VRAM, Standard is usually 12-16GB, Pro is usually 24GB+, and Cloud uses partner credits."
                    >
                      Not sure your VRAM?
                    </span>{' '}
                    6-8GB = Lite, 12-16GB = Standard, 24GB+ = Pro, Cloud = credits.
                  </div>
                  {openWorkflowHint && (
                    <div className="mt-1 text-[9px] text-green-400">{openWorkflowHint}</div>
                  )}
                  <div className="mt-2 space-y-2">
                    {currentCategoryWorkflowGroups.map((group) => (
                      <div key={group.id} className="space-y-1">
                        {currentCategoryWorkflowGroups.length > 1 && (
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-[10px] font-medium uppercase tracking-wider text-sf-text-muted">
                              {group.label}
                            </div>
                            <div className="text-[9px] text-sf-text-muted">
                              {group.helper}
                            </div>
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {group.workflows.map((wf) => {
                            const isActiveWorkflow = workflowId === wf.id
                            const tierMeta = getWorkflowTierMeta(wf.id)
                            const runtimeLabel = formatWorkflowHardwareRuntime(wf.id)
                            return (
                              <button
                                key={wf.id}
                                onClick={() => setWorkflowId(wf.id)}
                                className={`min-w-[220px] flex-1 px-3 py-2 rounded-lg border text-xs text-left transition-colors ${
                                  isActiveWorkflow
                                    ? 'bg-sf-accent/20 border-sf-accent text-sf-accent'
                                    : 'bg-sf-dark-800 border-sf-dark-600 text-sf-text-muted hover:border-sf-dark-500'
                                }`}
                              >
                                <div className="font-medium">{wf.label}</div>
                                <div className="text-[9px] opacity-70 mt-0.5">{wf.description}</div>
                                <div className="mt-1 flex items-center justify-between gap-1">
                                  <span className={`px-1.5 py-0.5 rounded border text-[9px] ${tierMeta?.badgeClass || 'border-sf-dark-600 bg-sf-dark-700 text-sf-text-muted'}`}>
                                    {tierMeta?.shortLabel || 'Unknown'}
                                  </span>
                                  <span className="text-[9px] opacity-70 whitespace-nowrap">{runtimeLabel}</span>
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Workflow-specific settings */}
                {category === 'video' && (
                  <>
                {/* Prompt */}
                <div>
                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Prompt</label>
                  <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={3}
                    className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-none"
                    placeholder="Describe the video you want to generate..."
                  />
                </div>
                <div>
                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Negative Prompt</label>
                  <textarea value={negativePrompt} onChange={e => setNegativePrompt(e.target.value)} rows={2}
                    className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-none"
                    placeholder="What to avoid..."
                  />
                </div>
                {/* Cinematography tags */}
                <div>
                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider mb-1 block">Cinematography Tags</label>
                  <CinematographyTags selectedTags={selectedTags}
                    onAddTag={t => setSelectedTags(prev => [...prev, t])}
                    onRemoveTag={t => setSelectedTags(prev => prev.filter(x => x !== t))}
                  />
                </div>
                {workflowId === 'wan22-i2v' && (
                  <div className="p-2 rounded-lg bg-sf-dark-800/60 border border-sf-dark-700">
                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">WAN 2.2 Quality Preset</label>
                    <select
                      value={wanQualityPreset}
                      onChange={(e) => setWanQualityPreset(e.target.value)}
                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                    >
                      <option value="face-lock">Face Lock (recommended for character consistency)</option>
                      <option value="balanced">Balanced (default WAN behavior)</option>
                    </select>
                    <p className="mt-1 text-[9px] text-sf-text-muted">
                      Face Lock increases sampler quality and adds identity-preserving prompt guards. Use Balanced for faster, looser motion.
                    </p>
                  </div>
                )}
                {/* Duration / Resolution / FPS / Seed */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Duration</label>
                    <div className="flex gap-1 mt-1">
                      {videoDurationPresets.map(d => (
                        <button key={d} onClick={() => setDuration(d)}
                          className={`flex-1 py-1 rounded text-xs ${duration === d ? 'bg-sf-accent text-white' : 'bg-sf-dark-800 text-sf-text-muted hover:bg-sf-dark-700'}`}
                        >{d}s</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Resolution</label>
                    <select value={`${resolution.width}x${resolution.height}`}
                      onChange={e => { const [w, h] = e.target.value.split('x').map(Number); setResolution({ width: w, height: h }) }}
                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                    >
                      <optgroup label="16:9 Landscape">
                        {['ltx23-i2v', 'ltx23-ia2v', 'ltx23-t2v'].includes(workflowId) && <option value="3840x2160">3840x2160 (UHD)</option>}
                        <option value="1920x1080">1920x1080</option>
                        <option value="1280x720">1280x720</option>
                        <option value="960x540">960x540</option>
                        <option value="1024x576">1024x576</option>
                        <option value="768x512">768x512</option>
                      </optgroup>
                      <optgroup label="9:16 Portrait">
                        {['ltx23-i2v', 'ltx23-ia2v', 'ltx23-t2v'].includes(workflowId) && <option value="2160x3840">2160x3840 (Vertical UHD)</option>}
                        <option value="1080x1920">1080x1920</option>
                        <option value="720x1280">720x1280</option>
                        <option value="540x960">540x960</option>
                        <option value="576x1024">576x1024</option>
                        <option value="512x768">512x768</option>
                      </optgroup>
                    </select>
                    {aspectRatioWarning && (
                      <div className="mt-2 p-2 bg-yellow-500/10 border border-yellow-500/30 rounded text-[10px] text-yellow-400">
                        <div className="font-medium mb-1">⚠ Aspect Ratio Mismatch</div>
                        <div className="text-[9px] opacity-90">
                          Input: <strong>{aspectRatioWarning.inputResolution}</strong> ({aspectRatioWarning.inputLabel})
                          <br />
                          Output: <strong>{aspectRatioWarning.outputResolution}</strong> ({aspectRatioWarning.outputLabel})
                          <br />
                          <span className="mt-1 block">
                            The input image will be resized/stretched to match the output resolution, which may cause distortion or cropping.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">FPS</label>
                    <select value={fps} onChange={e => setFps(Number(e.target.value))}
                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                    >
                      <option value={24}>24 fps</option>
                      <option value={30}>30 fps</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Seed</label>
                    <div className="flex gap-1 mt-1">
                      <input type="number" value={seed} onChange={e => setSeed(Number(e.target.value))}
                        className="flex-1 bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                      />
                      <button onClick={randomizeSeed} className="p-1 bg-sf-dark-700 hover:bg-sf-dark-600 rounded" title="Randomize">
                        <RefreshCw className="w-3 h-3 text-sf-text-muted" />
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {category === 'image' && (
              <>
                <div>
                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Prompt</label>
                  <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={3}
                    className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-none"
                    placeholder={
                      workflowId === 'image-edit' || workflowId === 'seedream-5-lite-image-edit'
                        ? 'Describe the edit (e.g. remove person on left or change color of car)'
                        : (workflowId === 'z-image-turbo' || workflowId === 'nano-banana-2' || workflowId === 'grok-text-to-image' || workflowId === 'nano-banana-pro')
                          ? 'Describe the image you want to generate...'
                          : 'Camera angle prompts are preset for this workflow'
                    }
                  />
                </div>
                {workflowId === 'image-edit' && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Steps</label>
                        <input type="number" value={editSteps} onChange={e => setEditSteps(Number(e.target.value))} min={1} max={100}
                          className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">CFG Scale</label>
                        <input type="number" value={editCfg} onChange={e => setEditCfg(Number(e.target.value))} min={1} max={20} step={0.5}
                          className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Reference images (optional)</label>
                      <p className="text-[9px] text-sf-text-muted mt-0.5 mb-1">Qwen can use 1–2 reference images for style or subject. Annotate the same image with circles and labels (e.g. &quot;remove this&quot;) then use as ref.</p>
                      {assets.filter(a => a.type === 'image').length === 0 && !annotationModalOpen && (
                        <p className="text-[9px] text-sf-text-muted mb-1.5">Add images in the <strong>Assets</strong> panel, or use <strong>Annotate image…</strong> to mark up your input.</p>
                      )}
                      <div className="flex items-center gap-2 mb-1.5">
                        <button
                          type="button"
                          onClick={openAnnotationModal}
                          disabled={annotationPreparing}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary text-xs"
                        >
                          {annotationPreparing ? <Loader2 className="w-3 h-3 animate-spin" /> : <PenLine className="w-3 h-3" />}
                          {annotationPreparing ? 'Preparing frame…' : 'Annotate image…'}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={referenceAssetId1 || ''}
                          onChange={e => setReferenceAssetId1(e.target.value || null)}
                          className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                        >
                          <option value="">None</option>
                          {assets.filter(a => a.type === 'image').map(a => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                        <select
                          value={referenceAssetId2 || ''}
                          onChange={e => setReferenceAssetId2(e.target.value || null)}
                          className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                        >
                          <option value="">None</option>
                          {assets.filter(a => a.type === 'image').map(a => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}
                {imageResolutionControlVisible && (
                  <div>
                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Image Size</label>
                    <select
                      value={selectedImageResolutionValue}
                      onChange={e => {
                        const [w, h] = e.target.value.split('x').map(Number)
                        setImageResolution({ width: w, height: h })
                      }}
                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                    >
                      {imageResolutionOptions.map((option) => (
                        <option
                          key={`image-resolution-${workflowId}-${option.id}`}
                          value={`${option.width}x${option.height}`}
                        >
                          {option.label} ({option.width}x{option.height})
                        </option>
                      ))}
                    </select>
                    {imageResolutionHelperText && (
                      <p className="mt-1 text-[9px] text-sf-text-muted">
                        {imageResolutionHelperText}
                      </p>
                    )}
                  </div>
                )}
                {seedreamUsesInputResolution && (
                  <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/40 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Image Size</div>
                    <div className="mt-1 text-xs text-sf-text-primary">
                      {selectedAssetNativeResolution
                        ? `${selectedAssetNativeResolution.width}x${selectedAssetNativeResolution.height} (inherits input)`
                        : 'Inherits input image dimensions'}
                    </div>
                    <p className="mt-1 text-[9px] text-sf-text-muted">
                      Seedream edits keep the source image size instead of using a separate output-size preset.
                    </p>
                  </div>
                )}
                {(workflowId === 'multi-angles' || workflowId === 'multi-angles-scene') && (
                  <div className="p-3 bg-sf-dark-800/50 rounded-lg">
                    <div className="text-[10px] text-sf-text-muted">This workflow generates <strong className="text-sf-text-primary">8 camera angles</strong> from your input image:</div>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {['Close-up', 'Wide', '45 Right', '90 Right', 'Aerial', 'Low Angle', '45 Left', '90 Left'].map(a => (
                        <span key={a} className="px-2 py-0.5 bg-sf-dark-700 rounded text-[9px] text-sf-text-secondary">{a}</span>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Seed</label>
                  <div className="flex gap-1 mt-1">
                    <input type="number" value={seed} onChange={e => setSeed(Number(e.target.value))}
                      className="flex-1 bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                    />
                    <button onClick={randomizeSeed} className="p-1 bg-sf-dark-700 hover:bg-sf-dark-600 rounded">
                      <RefreshCw className="w-3 h-3 text-sf-text-muted" />
                    </button>
                  </div>
                </div>
              </>
            )}

            {category === 'audio' && (
              <>
                <div>
                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Style Tags</label>
                  <textarea value={musicTags} onChange={e => setMusicTags(e.target.value)} rows={2}
                    className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-none"
                    placeholder="cinematic orchestral, epic, dramatic, strings, brass"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Lyrics (optional)</label>
                  <textarea value={lyrics} onChange={e => setLyrics(e.target.value)} rows={4}
                    className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-none"
                    placeholder={workflowId === 'music-gen-yue2' ? '[Verse]\nYour lyrics here\n\n[Chorus]\nYour chorus here' : 'Leave empty for instrumental...'}
                  />
                  {workflowId === 'music-gen-yue2' && (
                    <p className="mt-1 text-[10px] text-sf-text-muted">Empty lyrics requests an instrumental, without guaranteeing no vocals. Describe tempo and key in Music style.</p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {workflowId === 'music-gen-yue2' ? <div className="col-span-2 space-y-1.5">
                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Song length</label>
                    <select aria-label="Song length" value={musicLengthMode} onChange={event => setMusicLengthMode(event.target.value)}
                      className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary">
                      <option value="automatic">Automatic</option>
                      <option value="custom">Custom maximum</option>
                    </select>
                    {musicLengthMode === 'custom' && <label className="block text-[10px] text-sf-text-muted">
                      Maximum seconds
                      <input type="number" aria-label="YuE2 maximum seconds" min={MUSIC_DURATION_MIN} max={YUE2_CUSTOM_DURATION_MAX} step="1" value={yue2CustomDuration}
                        onChange={event => {
                          const value = event.target.value
                          if (value === '' || Number.isFinite(Number(value))) setYue2CustomDuration(value === '' ? '' : Number(value))
                        }}
                        onBlur={event => setYue2CustomDuration(resolveMusicLength({ backend: 'yue2', lengthMode: 'custom', durationSeconds: event.target.value }).durationSeconds)}
                        className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary" />
                    </label>}
                    <p className="text-[10px] text-sf-text-muted">{musicLengthMode === 'automatic'
                      ? `YuE2 chooses the ending, with a ${YUE2_AUTOMATIC_DURATION / 60}-minute safety limit.`
                      : 'The song can end earlier than this maximum.'} Reaching the limit may cut off the song.</p>
                  </div> : <div>
                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Duration</label>
                    <div className="flex gap-1 mt-1">
                      {[15, 30, 60, 120].map(d => (
                        <button key={d} onClick={() => setMusicDuration(d)}
                          className={`flex-1 py-1 rounded text-xs ${musicDuration === d ? 'bg-sf-accent text-white' : 'bg-sf-dark-800 text-sf-text-muted hover:bg-sf-dark-700'}`}
                        >{d}s</button>
                      ))}
                    </div>
                  </div>}
                  {workflowId !== 'music-gen-yue2' && <div>
                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">BPM</label>
                    <input type="number" value={bpm} onChange={e => setBpm(Number(e.target.value))} min={40} max={240}
                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                    />
                  </div>}
                  {workflowId !== 'music-gen-yue2' && <div>
                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Key / Scale</label>
                    <select value={keyscale} onChange={e => setKeyscale(e.target.value)}
                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                    >
                      {['C major', 'C minor', 'D major', 'D minor', 'E major', 'E minor', 'F major', 'F minor', 'G major', 'G minor', 'A major', 'A minor', 'B major', 'B minor'].map(k => (
                        <option key={k} value={k}>{k}</option>
                      ))}
                    </select>
                  </div>}
                  <div>
                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Seed</label>
                    <div className="flex gap-1 mt-1">
                      <input type="number" value={seed} onChange={e => setSeed(Number(e.target.value))}
                        className="flex-1 bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                      />
                      <button onClick={randomizeSeed} className="p-1 bg-sf-dark-700 hover:bg-sf-dark-600 rounded">
                        <RefreshCw className="w-3 h-3 text-sf-text-muted" />
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
              </>
            )}

            {generationMode === 'yolo' && (
              <>
                {!workflowDetailOpen ? (
                  <WorkflowBrowser
                    workflows={visibleWorkflowManifests}
                    selectedWorkflowId={selectedWorkflowManifest?.id || ''}
                    route={workflowRoute}
                    variant="create-launcher"
                    onRouteChange={handleWorkflowRouteChange}
                    onSelectWorkflow={handleWorkflowManifestSelect}
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setWorkflowDetailOpen(false)}
                      className={`${isYoloMusicMode ? '' : 'sticky top-0 z-20 '}inline-flex items-center gap-2 self-start rounded-lg border border-sf-dark-700 bg-sf-dark-950/90 px-3 py-1.5 text-xs text-sf-text-secondary shadow-sm backdrop-blur transition-colors hover:border-sf-dark-500 hover:text-sf-text-primary`}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Back to create workflows
                    </button>

                {(isAdEasyMode || isBusinessAdCreator || isUgcAdCreator) ? (
                  <ActiveAdEasyComponent
                    assets={assets}
                    generationQueue={generationQueue}
                    yoloActivePlan={yoloActivePlan}
                    yoloQueueVariants={yoloQueueVariants}
                    yoloStoryboardAssetMap={yoloStoryboardAssetMap}
                    yoloUgcVoiceAssetMap={yoloUgcVoiceAssetMap}
                    yoloStoryboardReadyCount={yoloStoryboardReadyCount}
                    yoloActivePlanIsStale={yoloActivePlanIsStale}
                    yoloDependencyCheckInProgress={yoloDependencyCheckInProgress}
                    yoloAdCustomKeyframeWorkflow={yoloAdCustomKeyframeWorkflow}
                    yoloAdCustomKeyframeValidation={yoloAdCustomKeyframeValidation}
                    yoloCustomKeyframeBridgeStatus={yoloMusicCustomKeyframeBridgeStatus}
                    yoloCustomKeyframeBridgeBusy={yoloMusicCustomKeyframeBridgeBusy}
                    yoloScript={yoloScript}
                    setYoloScript={setYoloScript}
                    setYoloStyleNotes={setYoloStyleNotes}
                    setYoloAdBrandName={setYoloAdBrandName}
                    setYoloAdProductName={setYoloAdProductName}
                    setYoloAdColorPalette={setYoloAdColorPalette}
                    setYoloAdLogoConstraints={setYoloAdLogoConstraints}
                    setYoloAdSpokespersonRole={setYoloAdSpokespersonRole}
                    setYoloAdWardrobeNotes={setYoloAdWardrobeNotes}
                    setYoloAdProductAssetId={setYoloAdProductAssetId}
                    setYoloAdModelAssetId={setYoloAdModelAssetId}
                    setYoloAdFormatPreset={setYoloAdFormatPreset}
                    setYoloAdPlatformPreset={setYoloAdPlatformPreset}
                    setYoloAdStoryboardSource={setYoloAdStoryboardSource}
                    setYoloAdStoryboardTier={setYoloAdStoryboardTier}
                    setYoloAdVideoSource={setYoloAdVideoSource}
                    setYoloAdVideoTier={setYoloAdVideoTier}
                    setYoloAdLocalVideoWorkflowId={setYoloAdLocalVideoWorkflowId}
                    setYoloTargetDuration={setYoloTargetDuration}
                    setYoloShotsPerScene={setYoloShotsPerScene}
                    setYoloAnglesPerShot={setYoloAnglesPerShot}
                    setYoloTakesPerAngle={setYoloTakesPerAngle}
                    setYoloVideoFps={setYoloVideoFps}
                    setResolution={setResolution}
                    setImageResolution={setImageResolution}
                    handleBuildActiveYoloPlan={handleBuildActiveYoloPlan}
                    handleQueueYoloStoryboards={handleQueueYoloStoryboards}
                    handleQueueYoloShotStoryboard={handleQueueYoloShotStoryboard}
                    handleQueueYoloShotStoryboards={handleQueueYoloShotStoryboards}
                    handleQueueYoloVideos={handleQueueYoloVideos}
                    handleQueueYoloShotVideo={handleQueueYoloShotVideo}
                    handleQueueYoloShotVideos={handleQueueYoloShotVideos}
                    handleQueueUgcVoices={handleQueueUgcVoices}
                    handleQueueUgcVoicePreviews={handleQueueUgcVoicePreviews}
                    handleQueueUgcOneShot={handleQueueUgcOneShot}
                    voicePreviews={voicePreviews}
                    handleOpenYoloAdCustomKeyframeWorkflowInComfyUi={handleOpenYoloAdCustomKeyframeWorkflowInComfyUi}
                    handleImportYoloAdCustomKeyframeWorkflow={handleImportYoloAdCustomKeyframeWorkflow}
                    handleClearYoloAdCustomKeyframeWorkflow={handleClearYoloAdCustomKeyframeWorkflow}
                    handleInstallYoloMusicCustomKeyframeBridge={handleInstallYoloMusicCustomKeyframeBridge}
                    handleCheckYoloMusicCustomKeyframeBridge={handleCheckYoloMusicCustomKeyframeBridge}
                    handleYoloShotImageBeatChange={handleYoloShotImageBeatChange}
                    handleYoloShotVideoBeatChange={handleYoloShotVideoBeatChange}
                    handleYoloShotTakesChange={handleYoloShotTakesChange}
                    handleAssembleAdTimeline={handleAssembleAdTimeline}
                  />
                ) : isYoloMusicMode ? (
                  <MusicVideoEasyMode
                    draftStorageScope={generateWorkspaceProjectScope}
                    assets={assets}
                    yoloMusicAudioAssets={yoloMusicAudioAssets}
                    handleImportYoloMusicAudio={handleImportYoloMusicAudio}
                    yoloMusicAudioImporting={yoloMusicAudioImporting}
                    yoloMusicAudioAssetId={yoloMusicAudioAssetId}
                    setYoloMusicAudioAssetId={setYoloMusicAudioAssetId}
                    yoloMusicAudioKind={yoloMusicAudioKind}
                    setYoloMusicAudioKind={setYoloMusicAudioKind}
                    yoloMusicAsrLanguage={yoloMusicAsrLanguage}
                    setYoloMusicAsrLanguage={setYoloMusicAsrLanguage}
                    yoloMusicAudioAsset={yoloMusicAudioAsset}
                    yoloMusicStyleNotes={yoloMusicStyleNotes}
                    setYoloMusicStyleNotes={setYoloMusicStyleNotes}
                    yoloMusicTranscribingSrt={yoloMusicTranscribingSrt}
                    yoloMusicTranscriptionStatus={yoloMusicTranscriptionStatus}
                    handleYoloMusicTranscribeSrt={handleYoloMusicTranscribeSrt}
                    yoloMusicProvidedLyrics={yoloMusicProvidedLyrics}
                    setYoloMusicProvidedLyrics={setYoloMusicProvidedLyrics}
                    yoloMusicAlignProvidedLyrics={yoloMusicAlignProvidedLyrics}
                    setYoloMusicAlignProvidedLyrics={setYoloMusicAlignProvidedLyrics}
                    yoloMusicConcept={yoloMusicConcept}
                    setYoloMusicConcept={setYoloMusicConcept}
                    yoloMusicSongMap={yoloMusicSongMap}
                    setYoloMusicSongMap={setYoloMusicSongMap}
                    yoloMusicLyrics={yoloMusicLyrics}
                    setYoloMusicLyrics={setYoloMusicLyrics}
                    yoloMusicParsedLyrics={yoloMusicParsedLyrics}
                    yoloMusicScript={yoloMusicScript}
                    setYoloMusicScript={setYoloMusicScript}
                    yoloMusicCast={yoloMusicCast}
                    yoloMusicResolvedCast={yoloMusicResolvedCast}
                    yoloMusicPlaces={yoloMusicPlaces}
                    setYoloMusicPlaces={setYoloMusicPlaces}
                    setYoloMusicCast={setYoloMusicCast}
                    yoloMusicKeyframeWorkflowId={yoloStoryboardWorkflowId}
                    setYoloMusicKeyframeWorkflowId={setYoloMusicKeyframeWorkflowId}
                    yoloMusicKeyframeWorkflowOptions={YOLO_MUSIC_KEYFRAME_WORKFLOW_OPTIONS}
                    yoloMusicCustomKeyframeWorkflow={yoloMusicCustomKeyframeWorkflow}
                    yoloMusicCustomKeyframeValidation={yoloMusicCustomKeyframeValidation}
                    handleImportYoloMusicCustomKeyframeWorkflow={handleImportYoloMusicCustomKeyframeWorkflow}
                    handleOpenYoloMusicCustomKeyframeWorkflowInComfyUi={handleOpenYoloMusicCustomKeyframeWorkflowInComfyUi}
                    handleClearYoloMusicCustomKeyframeWorkflow={handleClearYoloMusicCustomKeyframeWorkflow}
                    customKeyframeBridgeStatus={yoloMusicCustomKeyframeBridgeStatus}
                    customKeyframeBridgeBusy={yoloMusicCustomKeyframeBridgeBusy}
                    handleInstallYoloMusicCustomKeyframeBridge={handleInstallYoloMusicCustomKeyframeBridge}
                    handleCheckYoloMusicCustomKeyframeBridge={handleCheckYoloMusicCustomKeyframeBridge}
                    yoloMusicVideoWorkflowId={yoloDefaultVideoWorkflowId}
                    setYoloMusicVideoWorkflowId={setYoloMusicVideoWorkflowId}
                    yoloMusicVideoQuality={yoloMusicVideoQuality}
                    yoloMusicCloudVideoLevel={yoloMusicCloudVideoLevel}
                    setYoloMusicCloudVideoLevel={setYoloMusicCloudVideoLevel}
                    setYoloMusicVideoQuality={setYoloMusicVideoQuality}
                    yoloMusicVideoWorkflowOptions={YOLO_MUSIC_VIDEO_WORKFLOW_OPTIONS}
                    yoloMusicCustomVideoWorkflow={yoloMusicCustomVideoWorkflow}
                    yoloMusicCustomVideoValidation={yoloMusicCustomVideoValidation}
                    handleImportYoloMusicCustomVideoWorkflow={handleImportYoloMusicCustomVideoWorkflow}
                    handleOpenYoloMusicCustomVideoWorkflowInComfyUi={handleOpenYoloMusicCustomVideoWorkflowInComfyUi}
                    handleClearYoloMusicCustomVideoWorkflow={handleClearYoloMusicCustomVideoWorkflow}
                    handleOpenYoloMusicCustomStarter={handleOpenYoloMusicCustomStarter}
                    handleUseYoloMusicLibraryWorkflow={handleUseYoloMusicLibraryWorkflow}
                    handleYoloMusicCastAdd={handleYoloMusicCastAdd}
                    handleYoloMusicCastRemove={handleYoloMusicCastRemove}
                    handleYoloMusicCastAssetChange={handleYoloMusicCastAssetChange}
                    handleYoloMusicCastSlugChange={handleYoloMusicCastSlugChange}
                    handleYoloMusicCastLabelChange={handleYoloMusicCastLabelChange}
                    handleYoloMusicCastRoleChange={handleYoloMusicCastRoleChange}
                    handleYoloMusicCastNotesChange={handleYoloMusicCastNotesChange}
                    handleImportYoloMusicCastImage={handleImportYoloMusicCastImage}
                    yoloMusicCastImageImporting={yoloMusicCastImageImporting}
                    queuePeopleWizardJob={queuePeopleWizardJob}
                    canUsePeopleWizardGeneration={Boolean(BUILTIN_WORKFLOW_PATHS[FLUX2_KLEIN_WORKFLOW_ID])}
                    generationQueue={generationQueue}
                    yoloActivePlan={yoloActivePlan}
                    yoloQueueVariants={yoloQueueVariants}
                    yoloStoryboardAssetMap={yoloStoryboardAssetMap}
                    yoloStoryboardReadyCount={yoloStoryboardReadyCount}
                    yoloActivePlanIsStale={yoloActivePlanIsStale}
                    yoloDependencyCheckInProgress={yoloDependencyCheckInProgress}
                    handleBuildActiveYoloPlan={handleBuildActiveYoloPlan}
                    handleQueueYoloStoryboards={handleQueueYoloStoryboards}
                    handleQueueYoloShotStoryboard={handleQueueYoloShotStoryboard}
                    handleQueueYoloShotStoryboards={handleQueueYoloShotStoryboards}
                    handleReplaceYoloMusicKeyframe={handleReplaceYoloMusicKeyframe}
                    handleReplaceYoloMusicVideo={handleReplaceYoloMusicVideo}
                    handleQueueYoloVideos={handleQueueYoloVideos}
                    handleQueueYoloShotVideo={handleQueueYoloShotVideo}
                    handleQueueYoloShotVideos={handleQueueYoloShotVideos}
                    handleYoloShotImageBeatChange={handleYoloShotImageBeatChange}
                    handleYoloShotNanoBananaReferencesChange={handleYoloShotNanoBananaReferencesChange}
                    handleYoloShotVideoBeatChange={handleYoloShotVideoBeatChange}
                    handleCopyMusicVideoLlmPrompt={handleCopyMusicVideoLlmPrompt}
                    handleAssembleMusicVideoTimeline={handleAssembleMusicVideoTimeline}
                    setYoloVideoFps={setYoloVideoFps}
                    setResolution={setResolution}
                    setImageResolution={setImageResolution}
                  />
                ) : isYoloShortFilmMode ? (
                  <ShortFilmEasyMode
                    assets={assets}
                    generationQueue={generationQueue}
                    onQueueVoices={handleQueueShortFilmVoices}
                    onQueueKeyframes={handleQueueShortFilmKeyframes}
                    onQueueVideos={handleQueueShortFilmVideos}
                    setYoloVideoFps={setYoloVideoFps}
                    setResolution={setResolution}
                    setImageResolution={setImageResolution}
                  />
                ) : (
                  <>
                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-900/40 p-2">
                      <div
                        role="tablist"
                        aria-label="Director workflow steps"
                        className="flex items-center gap-1 p-1 rounded-lg bg-sf-dark-800 border border-sf-dark-700"
                      >
                        {DIRECTOR_SUBTABS.map((tab) => {
                          const isActive = directorSubTab === tab.id
                          const needsPlan = tab.id === 'scene-shot' || tab.id === 'video-pass'
                          const needsStoryboard = tab.id === 'video-pass' && yoloStoryboardReadyCount === 0
                          const isDisabled = (needsPlan && !yoloCanEditScenes) || needsStoryboard
                          const disabledTitle = !yoloCanEditScenes
                            ? 'Build a plan first to unlock this step'
                            : 'Create at least one keyframe to unlock Videos'
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              disabled={isDisabled}
                              onClick={() => setDirectorSubTab(tab.id)}
                              title={isDisabled ? disabledTitle : ''}
                              className={`flex-1 px-3 py-1.5 rounded text-xs transition-colors ${
                                isDisabled
                                  ? 'text-sf-text-muted/60 cursor-not-allowed'
                                  : isActive
                                    ? 'bg-sf-accent text-white'
                                    : 'text-sf-text-muted hover:text-sf-text-primary hover:bg-sf-dark-700'
                              }`}
                            >
                              {tab.label}
                            </button>
                          )
                        })}
                      </div>
                      <div className="mt-2 rounded-lg border border-sf-accent/40 bg-gradient-to-r from-sf-accent/20 via-sf-dark-800/90 to-sf-dark-900/90 px-3 py-2.5 text-center ring-1 ring-sf-accent/20 shadow-sm">
                        <div className="text-[10px] uppercase tracking-[0.12em] text-sf-accent/90 font-semibold">
                          Current Step: {yoloSubTabTitle}
                        </div>
                        <div className="mt-1 text-sm md:text-base font-semibold leading-snug text-sf-text-primary">
                          {yoloSubTabHelperText}
                        </div>
                      </div>
                    </div>

                    {directorSubTab === 'plan-script' && isYoloMusicMode && (
                      <>
                        {/*
                          Music Video brief — lyrics-first. Produces a plan with
                          {shotType, audioStart, length, shotPrompt, referenceImagePrompt}
                          that feeds the shared storyboard + video passes.
                          Gotcha: the LTX 2.3 audio-conditioned workflow cannot be
                          swapped for cloud (no lip-sync grounding elsewhere) — the
                          Quality picker in Setup only affects the storyboard/still
                          pass, not the video pass.
                        */}
                        <div>
                          <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Audio Type</label>
                          <div className="mt-1 grid grid-cols-3 gap-1">
                            {MUSIC_VIDEO_AUDIO_KIND_OPTIONS.map((option) => {
                              const isSelected = yoloMusicAudioKind === option.id
                              return (
                                <button
                                  key={`audio-kind-${option.id}`}
                                  type="button"
                                  onClick={() => setYoloMusicAudioKind(option.id)}
                                  title={option.description}
                                  className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                    isSelected
                                      ? 'bg-sf-accent text-white'
                                      : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                  }`}
                                >
                                  {option.label}
                                </button>
                              )
                            })}
                          </div>
                          <div className="mt-1 text-[10px] text-sf-text-muted">
                            {getMusicVideoAudioKindOption(yoloMusicAudioKind)?.description || ''}
                          </div>

                          <div className="mt-3">
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Song Audio</label>
                              <button
                                type="button"
                                onClick={handleImportYoloMusicAudio}
                                disabled={yoloMusicAudioImporting || !currentProjectHandle}
                                title={currentProjectHandle ? 'Import a song audio file into this project.' : 'Open or create a project first.'}
                                className="inline-flex items-center gap-1.5 rounded border border-sf-accent/40 bg-sf-accent/10 px-2 py-1 text-[10px] font-medium text-sf-accent transition-colors hover:bg-sf-accent/20 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {yoloMusicAudioImporting ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Upload className="h-3 w-3" />
                                )}
                                {yoloMusicAudioImporting ? 'Importing' : 'Import song'}
                              </button>
                            </div>
                            <select
                              value={yoloMusicAudioAssetId || ''}
                              onChange={e => setYoloMusicAudioAssetId(e.target.value || null)}
                              className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                            >
                              <option value="">Pick an audio asset…</option>
                              {yoloMusicAudioAssets.map((asset) => (
                                <option key={asset.id} value={asset.id}>{asset.name}</option>
                              ))}
                            </select>
                            {yoloMusicAudioAssets.length === 0 && (
                              <div className="mt-1 text-[10px] text-yellow-400">
                                No song audio in this project yet.
                              </div>
                            )}
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">
                              Lyrics Timing
                            </label>
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              {yoloMusicParsedLyrics.isTimed && yoloMusicParsedLyrics.lines.length > 0 && (
                                <span className="text-[10px] text-emerald-400">
                                  {yoloMusicParsedLyrics.format.toUpperCase()} · {yoloMusicParsedLyrics.lines.length} timed lines
                                </span>
                              )}
                              {yoloMusicAlignProvidedLyrics && yoloMusicProvidedLyricsLines.length > 0 && (
                                <span className="text-[10px] text-sf-text-muted">Plain lyrics - {yoloMusicProvidedLyricsLines.length} lines</span>
                              )}
                              <button
                                type="button"
                                onClick={handleYoloMusicTranscribeSrt}
                                disabled={!yoloMusicAudioAsset || yoloMusicTranscribingSrt}
                                title={yoloMusicAudioAsset
                                  ? (yoloMusicAlignProvidedLyrics
                                    ? 'Align the pasted plain lyrics to the song audio and write the timed SRT output below.'
                                    : 'Transcribe the song audio into SRT and write it into the output box.')
                                  : 'Select a song audio asset first.'}
                                className="inline-flex items-center gap-1.5 rounded border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 text-[10px] font-medium text-cyan-200 transition-colors hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {yoloMusicTranscribingSrt ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Wand2 className="h-3 w-3" />
                                )}
                                {yoloMusicAlignProvidedLyrics ? 'Prepare Timing' : 'Transcribe song audio to SRT'}
                              </button>
                            </div>
                          </div>
                          <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-900/60 p-3">
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                              <div className="text-[10px] leading-5 text-sf-text-secondary">
                                <div className="font-semibold text-sf-text-primary">Lyrics source</div>
                                {yoloMusicAlignProvidedLyrics
                                  ? 'Paste plain lyrics below. Velorn listens to the selected audio for timing, then writes your lyrics as SRT.'
                                  : 'Velorn listens to the selected audio and writes timed SRT output.'}
                              </div>
                              <div className="inline-flex rounded-lg border border-sf-dark-600 bg-sf-dark-950 p-1">
                                <button
                                  type="button"
                                  aria-pressed={!yoloMusicAlignProvidedLyrics}
                                  onClick={() => setYoloMusicAlignProvidedLyrics(false)}
                                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    !yoloMusicAlignProvidedLyrics
                                      ? 'bg-sf-accent text-white'
                                      : 'text-sf-text-secondary hover:text-sf-text-primary'
                                  }`}
                                >
                                  Transcribe Song
                                </button>
                                <button
                                  type="button"
                                  aria-pressed={Boolean(yoloMusicAlignProvidedLyrics)}
                                  onClick={() => setYoloMusicAlignProvidedLyrics(true)}
                                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    yoloMusicAlignProvidedLyrics
                                      ? 'bg-sf-accent text-white'
                                      : 'text-sf-text-secondary hover:text-sf-text-primary'
                                  }`}
                                >
                                  Align My Lyrics
                                </button>
                              </div>
                            </div>
                          </div>
                          {yoloMusicAlignProvidedLyrics && (
                            <div className="mt-3 rounded-lg border border-sf-dark-700 bg-sf-dark-900/60 p-3">
                              <div className="mb-2 text-[10px] text-sf-text-muted">
                                Plain lyrics - {yoloMusicProvidedLyricsLines.length} lines
                              </div>
                              <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">
                                Plain Lyrics Input
                              </label>
                              <textarea
                                value={yoloMusicProvidedLyrics}
                                onChange={e => setYoloMusicProvidedLyrics(e.target.value)}
                                rows={6}
                                className="mt-1 w-full resize-y rounded-lg border border-sf-dark-600 bg-sf-dark-800 px-3 py-2 text-xs text-sf-text-primary outline-none focus:border-sf-accent"
                                placeholder={'Paste plain lyrics here, one line per row.\n\n[Rose]\nYou paint your eyelids with correction fluid moons\nChewed up saints on the floor\n\n[Jake]\nSwollen sound inside my head'}
                              />
                            </div>
                          )}
                          <div className="mt-3">
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">
                              SRT Output
                            </label>
                            <textarea
                              value={yoloMusicLyrics}
                              onChange={e => setYoloMusicLyrics(e.target.value)}
                              rows={10}
                              readOnly={!yoloMusicAlignProvidedLyrics}
                              className={`mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y ${yoloMusicParsedLyrics.isTimed ? 'font-mono' : ''} ${!yoloMusicAlignProvidedLyrics ? 'opacity-90' : ''}`}
                              placeholder={'Timed lyrics will appear here after transcription or alignment.\n\nThis box is the final SRT output, not the source lyrics input.'}
                            />
                          </div>
                          {yoloMusicParsedLyrics.error && (
                            <div className="mt-1 text-[10px] text-amber-400">
                              {yoloMusicParsedLyrics.error}
                            </div>
                          )}
                          {yoloMusicTranscriptionStatus && (
                            <div className="mt-1 text-[10px] text-cyan-300">
                              {yoloMusicTranscriptionStatus}
                            </div>
                          )}
                          <div className="mt-1 text-[10px] text-sf-text-muted">
                            {yoloMusicAlignProvidedLyrics
                              ? <>Alignment mode - paste plain lyrics, then generate timed SRT output for the planner to use.</>
                              : yoloMusicParsedLyrics.isTimed
                                ? <>Timed lyrics detected - planner uses real times to resolve each shot's <span className="font-mono text-sf-text-secondary">Lyric moment:</span> and to cross-check any <span className="font-mono text-sf-text-secondary">Start at:</span> the LLM produced.</>
                                : <>Transcription mode - generate SRT from song audio first. Optional <span className="font-mono text-sf-text-secondary">[Name]</span> tags above verses pick which cast member sings if you later switch to alignment mode.</>}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Concept (optional)</label>
                            <textarea
                              value={yoloMusicConcept}
                              onChange={e => setYoloMusicConcept(e.target.value)}
                              rows={3}
                              className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y"
                              placeholder="e.g. a lonely drive through neon-lit city streets, the singer never looks back."
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Song Style / Look Notes (optional)</label>
                            <textarea
                              value={yoloMusicStyleNotes}
                              onChange={e => setYoloMusicStyleNotes(e.target.value)}
                              rows={3}
                              className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y"
                              placeholder="e.g. grainy 16mm, warm tungsten interiors, cool neon exteriors, wardrobe: denim + leather."
                            />
                          </div>
                        </div>

                        <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/35 p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Project Style Cards</div>
                              <p className="mt-1 text-[10px] text-sf-text-secondary">
                                Pick a look once, then every shot and chat-AI prompt can inherit it through Style / Look Notes.
                              </p>
                            </div>
                            <span className="rounded-full border border-sf-dark-600 bg-sf-dark-900 px-2 py-0.5 text-[10px] text-sf-text-muted">
                              First-class style
                            </span>
                          </div>
                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                            {MUSIC_VIDEO_STYLE_CARD_OPTIONS.map((styleCard) => (
                              <button
                                key={styleCard.id}
                                type="button"
                                onClick={() => handleMusicStyleCardApply(styleCard.notes)}
                                className="rounded-lg border border-sf-dark-600 bg-sf-dark-900/70 px-3 py-2 text-left transition-colors hover:border-sf-accent/60 hover:bg-sf-accent/10"
                                title={styleCard.notes}
                              >
                                <div className="text-xs font-semibold text-sf-text-primary">{styleCard.label}</div>
                                <div className="mt-1 line-clamp-2 text-[10px] text-sf-text-muted">{styleCard.notes}</div>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">
                              Project Cast {yoloMusicCast.length > 0 ? `(${yoloMusicCast.length})` : ''}
                            </label>
                            <button
                              type="button"
                              onClick={handleYoloMusicCastAdd}
                              className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                            >
                              + Add cast member
                            </button>
                          </div>
                          {yoloMusicCast.length === 0 ? (
                            <div className="mt-1 rounded-lg border border-dashed border-sf-dark-600 bg-sf-dark-800/40 px-3 py-3 text-[11px] text-sf-text-muted">
                              No cast yet. Click <span className="text-sf-text-secondary">+ Add cast member</span> to pick
                              an image asset (a still of the singer / band member) and give them a short handle like
                              <span className="font-mono text-sf-text-secondary">rose</span>. You can then reference them in
                              your script with <span className="font-mono text-sf-text-secondary">Artist: rose</span> or in
                              lyrics with <span className="font-mono text-sf-text-secondary">[Rose]</span> tag lines.
                            </div>
                          ) : (
                            <div className="mt-1 space-y-1.5">
                              {yoloMusicCast.map((entry, idx) => {
                                const assetOption = assets.find((a) => a?.id === entry?.assetId && a?.type === 'image')
                                const isDefault = idx === 0
                                return (
                                  <div
                                    key={entry.id || `cast-row-${idx}`}
                                    className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/60 p-2"
                                  >
                                    <div className="grid grid-cols-1 md:grid-cols-[1fr_120px_1fr_120px_32px] gap-1.5 items-center">
                                      <select
                                        value={entry?.assetId || ''}
                                        onChange={(e) => handleYoloMusicCastAssetChange(entry.id, e.target.value || null)}
                                        className="bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary focus:outline-none focus:border-sf-accent"
                                      >
                                        <option value="">Pick image asset…</option>
                                        {assets.filter((asset) => asset?.type === 'image').map((asset) => (
                                          <option key={`cast-asset-${entry.id}-${asset.id}`} value={asset.id}>{asset.name}</option>
                                        ))}
                                      </select>
                                      <input
                                        type="text"
                                        value={entry?.slug || ''}
                                        onChange={(e) => handleYoloMusicCastSlugChange(entry.id, e.target.value)}
                                        placeholder="slug (e.g. rose)"
                                        className="bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary font-mono focus:outline-none focus:border-sf-accent"
                                      />
                                      <input
                                        type="text"
                                        value={entry?.label || ''}
                                        onChange={(e) => handleYoloMusicCastLabelChange(entry.id, e.target.value)}
                                        placeholder="Display name"
                                        className="bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary focus:outline-none focus:border-sf-accent"
                                      />
                                      <select
                                        value={entry?.role || 'lead'}
                                        onChange={(e) => handleYoloMusicCastRoleChange(entry.id, e.target.value)}
                                        className="bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary focus:outline-none focus:border-sf-accent"
                                      >
                                        {MUSIC_VIDEO_CAST_ROLE_OPTIONS.map((option) => (
                                          <option key={`cast-role-${entry.id}-${option.id}`} value={option.id}>{option.label}</option>
                                        ))}
                                      </select>
                                      <button
                                        type="button"
                                        onClick={() => handleYoloMusicCastRemove(entry.id)}
                                        className="h-7 w-7 rounded border border-sf-dark-600 text-sf-text-muted hover:text-red-400 hover:border-red-500/60 transition-colors flex items-center justify-center"
                                        title="Remove cast member"
                                        aria-label={`Remove cast member ${entry?.label || ''}`.trim()}
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </div>
                                    <input
                                      type="text"
                                      value={entry?.notes || ''}
                                      onChange={(e) => handleYoloMusicCastNotesChange(entry.id, e.target.value)}
                                      placeholder="Optional notes for the LLM brief, e.g. female voice, harsh vocal, guitarist, never sings"
                                      className="mt-1.5 w-full bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary focus:outline-none focus:border-sf-accent"
                                    />
                                    {isDefault && (
                                      <div className="mt-1 text-[10px] text-sf-text-muted">
                                        Default lead — used when a shot has no <span className="font-mono">Artist:</span> override and the matched lyric line has no <span className="font-mono">[Name]</span> tag.
                                      </div>
                                    )}
                                    {!assetOption && entry?.assetId && (
                                      <div className="mt-1 text-[10px] text-yellow-400">
                                        Image asset missing — it may have been deleted. Pick a replacement or remove this row.
                                      </div>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          )}
                          <div className="mt-2 text-[10px] text-sf-text-muted">
                            <div>
                              Reference cast in your script with <span className="font-mono text-sf-text-secondary">Artist: rose</span>,
                              <span className="font-mono text-sf-text-secondary">Artist: jake</span>, or
                              <span className="font-mono text-sf-text-secondary">Artist: both</span> (also
                              <span className="font-mono">all</span> / <span className="font-mono">band</span>). In lyrics, drop a tag line above the verse:
                              <span className="font-mono text-sf-text-secondary">[Rose]</span>,
                              <span className="font-mono text-sf-text-secondary">[Jake]</span>, or
                              <span className="font-mono text-sf-text-secondary">[Rose, Jake]</span>.
                              Section markers like <span className="font-mono">[Chorus]</span> and <span className="font-mono">[Verse 1]</span> are ignored.
                            </div>
                          </div>
                        </div>

                        <div>
                          {/* Tab strip — Master + one tab per saved alt pass.
                              Clicking a tab switches the script panel below to
                              that slot; the textarea rebinds automatically.
                              Shared renderer so the banner on Keyframes/Videos
                              can pivot between passes using the same controls. */}
                          {renderPassTabStrip('full')}

                          {/* Header row — contents depend on whether the
                              active tab is Master or an alt pass. */}
                          {yoloMusicIsMasterActive ? (
                            <>
                              <div className="flex items-center justify-between gap-2 mt-2">
                                <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Director Script</label>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      // Only overwrite when the script is empty — otherwise we'd
                                      // clobber the user's in-progress work. If they want a fresh
                                      // start, they can clear the textarea first.
                                      if (!yoloMusicScript.trim()) {
                                        setYoloMusicScript(MUSIC_VIDEO_SCRIPT_TEMPLATE)
                                      } else if (window.confirm('Replace the current script with the template?')) {
                                        setYoloMusicScript(MUSIC_VIDEO_SCRIPT_TEMPLATE)
                                      }
                                    }}
                                    className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                                  >
                                    Start from template
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => { void copyTextToClipboard(MUSIC_VIDEO_SCRIPT_TEMPLATE) }}
                                    className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                                  >
                                    Copy Template
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const llmPrompt = buildMusicVideoLLMPrompt({
                                        songName: yoloMusicAudioAsset?.name || '',
                                        songDurationSeconds: yoloMusicSongDurationSeconds,
                                        targetDuration: yoloMusicTargetDuration,
                                        concept: yoloMusicConcept,
                                        styleNotes: yoloMusicBriefStyleNotes,
                                        lyrics: yoloMusicLyrics,
                                        cast: yoloMusicResolvedCast,
                                        places: yoloMusicResolvedPlaces,
                                      })
                                      void copyTextToClipboard(llmPrompt)
                                    }}
                                    title="Copy a ready-to-paste prompt (cast + concept + lyrics/SRT + strict format spec) you can hand to Claude/GPT/Gemini to generate a timing-correct script."
                                    className="px-2 py-1 rounded border border-sf-accent/50 bg-sf-accent/10 text-[10px] text-sf-accent hover:bg-sf-accent/20 transition-colors"
                                  >
                                    Copy LLM Prompt
                                  </button>
                                </div>
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <span className="text-[10px] uppercase tracking-wider text-sf-text-muted">
                                  Alt passes:
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!yoloMusicScript.trim()) {
                                      setFormError('Write or paste your master Director Script first — alt passes inherit its timings.')
                                      return
                                    }
                                    // eslint-disable-next-line no-alert
                                    const variant = window.prompt(
                                      'Describe the alt performance setting (e.g. "Jake alone in the Volvo at night, dash glow on his face"). Leave blank to cancel.',
                                      ''
                                    )
                                    if (!variant || !variant.trim()) return
                                    handleCreateMusicAltScript({ passType: 'alt_performance', variantDescriptor: variant.trim() })
                                  }}
                                  title="Second performance pass in a different setting (car, rooftop, etc.) that intercuts with the master. Creates a new tab and copies the LLM prompt."
                                  className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                                >
                                  + Alt Performance
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleCreateMusicAltScript({ passType: 'environmental_broll' })
                                  }}
                                  title="No-performer b-roll of the world: empty rooms, exteriors, weather, landscapes. Creates a new tab and copies the LLM prompt."
                                  className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                                >
                                  + Environmental B-roll
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleCreateMusicAltScript({ passType: 'detail_broll' })
                                  }}
                                  title="Tight macro/insert b-roll: gear, objects, hands, textures. Creates a new tab and copies the LLM prompt."
                                  className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                                >
                                  + Detail B-roll
                                </button>
                                <span className="text-[10px] text-sf-text-muted">
                                  Each alt pass opens in its own tab and inherits this master's timings.
                                </span>
                              </div>
                            </>
                          ) : (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span className="px-1.5 py-0.5 rounded bg-sf-dark-700 text-[9px] font-bold tracking-wider text-sf-text-secondary">
                                  {getMusicVideoPassBadge(yoloMusicActiveAltScript.passType)}
                                </span>
                                <input
                                  type="text"
                                  value={yoloMusicActiveAltScript.label}
                                  onChange={(e) => handleMusicAltScriptRename(yoloMusicActiveAltScript.id, e.target.value)}
                                  placeholder="Pass label"
                                  className="flex-1 min-w-[8rem] max-w-[20rem] bg-sf-dark-900 border border-sf-dark-600 rounded px-2 py-1 text-[11px] text-sf-text-primary focus:outline-none focus:border-sf-accent"
                                />
                                {yoloMusicActiveAltScript.passType === 'alt_performance' && yoloMusicActiveAltScript.variantDescriptor && (
                                  <span className="text-[10px] text-sf-text-muted truncate" title={yoloMusicActiveAltScript.variantDescriptor}>
                                    variant: {yoloMusicActiveAltScript.variantDescriptor}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!yoloMusicScript.trim()) {
                                      setFormError('Write or paste your master Director Script first — this alt pass inherits its timings.')
                                      return
                                    }
                                    const prompt = buildMusicVideoAltPrompt({
                                      passType: yoloMusicActiveAltScript.passType,
                                      variantDescriptor: yoloMusicActiveAltScript.variantDescriptor,
                                    })
                                    void copyTextToClipboard(prompt)
                                  }}
                                  title="Re-copy this pass's LLM prompt using the CURRENT master script. Useful when the master changed after the pass was first created."
                                  className="px-2 py-1 rounded border border-sf-accent/50 bg-sf-accent/10 text-[10px] text-sf-accent hover:bg-sf-accent/20 transition-colors"
                                >
                                  Re-copy LLM Prompt
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMusicAltScriptDelete(yoloMusicActiveAltScript.id)}
                                  title="Delete this alt pass."
                                  className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-red-400 hover:border-red-500/60 transition-colors"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="mt-3 rounded-lg border border-sf-dark-700 bg-sf-dark-800/45 p-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Shot control chips</div>
                                <p className="mt-1 text-[10px] text-sf-text-secondary">
                                  Click a chip to add director-format guidance to the active script. These compile into the same Camera, Keyframe prompt, Motion prompt, and Shot type fields used by the planner.
                                </p>
                              </div>
                              <span className="rounded-full border border-sf-dark-600 bg-sf-dark-900 px-2 py-0.5 text-[10px] text-sf-text-muted">
                                LTX-style quick controls
                              </span>
                            </div>
                            <div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
                              {[
                                ['Camera', MUSIC_VIDEO_CAMERA_MOVE_OPTIONS],
                                ['Shot size', MUSIC_VIDEO_SHOT_SIZE_OPTIONS],
                                ['Energy', MUSIC_VIDEO_ENERGY_OPTIONS],
                                ['Performance mode', MUSIC_VIDEO_PERFORMANCE_MODE_OPTIONS],
                              ].map(([groupLabel, options]) => (
                                <div key={groupLabel} className="rounded-lg border border-sf-dark-700 bg-sf-dark-900/55 p-2">
                                  <div className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-sf-text-muted">{groupLabel}</div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {options.map((option) => (
                                      <button
                                        key={`${groupLabel}-${option.id}`}
                                        type="button"
                                        onClick={() => handleMusicScriptQuickChip(option.scriptLine)}
                                        className="rounded-full border border-sf-dark-600 px-2 py-1 text-[10px] text-sf-text-secondary transition-colors hover:border-sf-accent/60 hover:bg-sf-accent/10 hover:text-sf-text-primary"
                                        title={option.scriptLine}
                                      >
                                        {option.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          <textarea
                            value={yoloMusicIsMasterActive ? yoloMusicScript : yoloMusicActiveAltScript.script}
                            onChange={e => {
                              if (yoloMusicIsMasterActive) {
                                setYoloMusicScript(e.target.value)
                              } else {
                                handleMusicAltScriptChangeContent(yoloMusicActiveAltScript.id, e.target.value)
                              }
                            }}
                            rows={16}
                            className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y font-mono"
                            placeholder={yoloMusicIsMasterActive
                              ? 'Shot 1: ...\nStart at: 0:00\nLyric moment: "..."\nShot type: performance | performance_wide | b_roll\nArtist: rose | jake | both\nKeyframe prompt: ...\nMotion prompt: ...\nCamera: ...\nLength: 3\n\nShot 2: ...\n'
                              : 'Paste the alt pass output from your LLM here.\n\nShot 1: ...\nStart at: 0:00\nShot type: b_roll\nKeyframe prompt: ...\nMotion prompt: ...\nCamera: ...\nLength: 4\n\nShot 2: ...\n'
                            }
                          />
                          <div className="mt-1 text-[10px] text-sf-text-muted">
                            {yoloMusicIsMasterActive ? (
                              <>One shot per block. <span className="font-mono text-sf-text-secondary">Start at:</span> pins the shot to an absolute time (use the SRT above). <span className="font-mono text-sf-text-secondary">Shot type</span> drives whether the singer is visible lip-syncing (performance / performance_wide) or cut away (b_roll). Each shot runs the LTX 2.3 audio workflow independently.</>
                            ) : (
                              <>This is an alt <span className="text-sf-text-secondary">{getMusicVideoPassDisplayName(yoloMusicActiveAltScript.passType)}</span> pass. Click <span className="text-sf-text-secondary">Build Plan</span> to parse it into shots — after that the storyboard, keyframe, and video steps operate on this pass&apos;s shots just like the master. Switch back to Master anytime; each pass keeps its own plan.</>
                            )}
                          </div>
                          {!yoloMusicIsMasterActive && yoloMusicActiveAltParse && (() => {
                            const parse = yoloMusicActiveAltParse
                            if (parse.state === 'empty') {
                              return (
                                <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/40 px-3 py-2 text-[10px] text-sf-text-muted">
                                  Paste the LLM output above to see a parse preview (shot count, coverage, warnings).
                                </div>
                              )
                            }
                            if (parse.state === 'unparsed') {
                              return (
                                <div className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2">
                                  <div className="text-[10px] uppercase tracking-wider text-red-400">
                                    Could not parse this script
                                  </div>
                                  <div className="mt-1 text-[11px] text-red-200/90 leading-snug">
                                    The parser didn't find any valid shot blocks. Make sure each shot starts with <span className="font-mono">Shot N:</span> and includes at least a <span className="font-mono">Keyframe prompt</span> and <span className="font-mono">Motion prompt</span>.
                                  </div>
                                  {parse.warnings.length > 0 && (
                                    <ul className="mt-1 space-y-0.5">
                                      {parse.warnings.slice(0, 4).map((w, idx) => (
                                        <li key={`alt-unparsed-w-${idx}`} className="text-[10px] text-red-200/80 leading-snug">
                                          {w?.message || String(w)}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              )
                            }
                            const tone = parse.state === 'warning'
                              ? { border: 'border-yellow-500/40', bg: 'bg-yellow-500/10', label: 'text-yellow-400', body: 'text-yellow-200/90', soft: 'text-yellow-200/60' }
                              : { border: 'border-emerald-500/40', bg: 'bg-emerald-500/10', label: 'text-emerald-400', body: 'text-emerald-200/90', soft: 'text-emerald-200/60' }
                            const coveragePct = yoloMusicSongDurationSeconds > 0
                              ? Math.round((parse.totalLengthSec / yoloMusicSongDurationSeconds) * 100)
                              : null
                            return (
                              <div className={`mt-2 rounded-lg border ${tone.border} ${tone.bg} px-3 py-2`}>
                                <div className={`text-[10px] uppercase tracking-wider ${tone.label}`}>
                                  Parse preview · {parse.state === 'warning' ? `${parse.warnings.length} warning${parse.warnings.length === 1 ? '' : 's'}` : 'clean'}
                                </div>
                                <div className={`mt-1 text-[11px] ${tone.body} leading-snug flex flex-wrap gap-x-3 gap-y-0.5`}>
                                  <span><span className="font-mono">{parse.shotCount}</span> shot{parse.shotCount === 1 ? '' : 's'}</span>
                                  <span><span className="font-mono">{formatSecondsAsMMSS(parse.totalLengthSec)}</span> total length{coveragePct !== null ? ` (${coveragePct}% of song)` : ''}</span>
                                  {parse.coverageGaps.length > 0 && (
                                    <span className={tone.soft}>
                                      {parse.coverageGaps.length} gap{parse.coverageGaps.length === 1 ? '' : 's'}: {parse.coverageGaps.slice(0, 3).map((g) => `${formatSecondsAsMMSS(g.start)}–${formatSecondsAsMMSS(g.end)}`).join(', ')}{parse.coverageGaps.length > 3 ? '…' : ''}
                                    </span>
                                  )}
                                </div>
                                {parse.state === 'warning' && parse.warnings.length > 0 && (
                                  <ul className="mt-1 space-y-0.5">
                                    {parse.warnings.slice(0, 4).map((w, idx) => (
                                      <li key={`alt-w-${idx}`} className={`text-[11px] ${tone.body} leading-snug`}>
                                        {w?.message || String(w)}
                                      </li>
                                    ))}
                                    {parse.warnings.length > 4 && (
                                      <li className={`text-[10px] ${tone.soft}`}>
                                        …and {parse.warnings.length - 4} more.
                                      </li>
                                    )}
                                  </ul>
                                )}
                                <div className={`mt-1 text-[10px] ${tone.soft}`}>
                                  Live parse of the textarea. Click <span className="font-mono">Build Plan</span> to promote this into the shot plan for the Storyboard / Keyframes / Videos steps.
                                </div>
                              </div>
                            )
                          })()}
                          {!yoloMusicIsMasterActive
                            && yoloMusicActiveAltParse
                            && (yoloMusicActiveAltParse.state === 'ok' || yoloMusicActiveAltParse.state === 'warning')
                            && yoloMusicSongDurationSeconds > 0
                            && (() => {
                              // Coverage sparkline — a single-row horizontal bar where each
                              // parsed shot maps to a proportional slice of the song duration.
                              // Overlapping shots will overlap visually (that's fine; the
                              // planner warnings already flag overlaps).
                              const songDur = yoloMusicSongDurationSeconds
                              const scenes = yoloMusicActiveAltParse.scenes || []
                              const isWarning = yoloMusicActiveAltParse.state === 'warning'
                              const barColor = isWarning ? 'bg-yellow-400/80' : 'bg-emerald-400/80'
                              const segments = []
                              for (const scene of scenes) {
                                for (const shot of scene?.shots || []) {
                                  const start = Math.max(0, Number(shot?.audioStart ?? 0) || 0)
                                  const len = Math.max(0, Number(shot?.durationSeconds ?? shot?.length ?? 0) || 0)
                                  if (len <= 0) continue
                                  const leftPct = Math.min(100, (start / songDur) * 100)
                                  const widthPct = Math.max(0.4, Math.min(100 - leftPct, (len / songDur) * 100))
                                  segments.push({
                                    key: `${scene.id}-${shot.id}`,
                                    leftPct,
                                    widthPct,
                                    title: `${scene.label || `Shot ${scene.index}`} · ${formatSecondsAsMMSS(start)}–${formatSecondsAsMMSS(start + len)} (${len.toFixed(1)}s)`,
                                  })
                                }
                              }
                              if (segments.length === 0) return null
                              return (
                                <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/40 px-3 py-2">
                                  <div className="flex items-center justify-between text-[10px] text-sf-text-muted mb-1">
                                    <span className="uppercase tracking-wider">Coverage map</span>
                                    <span>
                                      <span className="font-mono text-sf-text-secondary">{formatSecondsAsMMSS(0)}</span>
                                      {' → '}
                                      <span className="font-mono text-sf-text-secondary">{formatSecondsAsMMSS(songDur)}</span>
                                    </span>
                                  </div>
                                  <div className="relative h-3 w-full rounded bg-sf-dark-900/70 overflow-hidden">
                                    {segments.map((seg) => (
                                      <div
                                        key={seg.key}
                                        className={`absolute top-0 bottom-0 ${barColor} rounded-sm`}
                                        style={{ left: `${seg.leftPct}%`, width: `${seg.widthPct}%` }}
                                        title={seg.title}
                                      />
                                    ))}
                                  </div>
                                  <div className="mt-1 text-[10px] text-sf-text-muted">
                                    Each bar is one parsed shot placed at its <span className="font-mono">Start at:</span> on the song timeline. Dark gaps are uncovered seconds — fill them in the LLM prompt if the pass needs full coverage.
                                  </div>
                                </div>
                              )
                            })()}
                          {!yoloMusicIsMasterActive
                            && yoloMusicActiveAltParse
                            && (yoloMusicActiveAltParse.state === 'ok' || yoloMusicActiveAltParse.state === 'warning')
                            && (() => {
                              const scenes = yoloMusicActiveAltParse.scenes || []
                              const flatShots = []
                              for (const scene of scenes) {
                                for (const shot of scene?.shots || []) {
                                  flatShots.push({ scene, shot })
                                }
                              }
                              if (flatShots.length === 0) return null
                              const truncate = (text, max = 140) => {
                                const s = String(text || '').trim()
                                if (!s) return ''
                                return s.length > max ? `${s.slice(0, max - 1)}…` : s
                              }
                              return (
                                <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/40">
                                  <button
                                    type="button"
                                    onClick={() => setAltPassBreakdownExpanded((prev) => !prev)}
                                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
                                  >
                                    <span className="text-[10px] uppercase tracking-wider text-sf-text-muted">
                                      Shot breakdown ({flatShots.length})
                                    </span>
                                    {altPassBreakdownExpanded ? (
                                      <ChevronDown className="h-3.5 w-3.5 text-sf-text-muted" />
                                    ) : (
                                      <ChevronRight className="h-3.5 w-3.5 text-sf-text-muted" />
                                    )}
                                  </button>
                                  {altPassBreakdownExpanded && (
                                    <div className="border-t border-sf-dark-700 px-3 py-2 max-h-80 overflow-y-auto space-y-2">
                                      {flatShots.map(({ scene, shot }) => {
                                        const start = Number(shot?.audioStart ?? 0) || 0
                                        const len = Number(shot?.durationSeconds ?? shot?.length ?? 0) || 0
                                        const musicShotType = String(shot?.musicShotType || '')
                                        const lyricMoment = String(shot?.scriptLyricMoment || '').trim()
                                        const keyframe = truncate(shot?.keyframePromptRaw || shot?.imageBeat)
                                        const motion = truncate(shot?.motionPromptRaw || shot?.videoBeat)
                                        const camera = String(shot?.cameraDirection || '').trim()
                                        return (
                                          <div
                                            key={`${scene.id}-${shot.id}`}
                                            className="rounded border border-sf-dark-700/60 bg-sf-dark-900/40 px-2 py-1.5"
                                          >
                                            <div className="flex items-center justify-between gap-2 text-[10px]">
                                              <span className="font-mono text-sf-text-secondary truncate">
                                                {scene.label || `Shot ${scene.index}`}
                                              </span>
                                              <span className="text-sf-text-muted flex items-center gap-2 flex-shrink-0">
                                                {musicShotType && (
                                                  <span className="rounded bg-sf-dark-700 px-1 py-[1px] text-[9px] uppercase tracking-wider">
                                                    {musicShotType}
                                                  </span>
                                                )}
                                                <span className="font-mono">
                                                  {formatSecondsAsMMSS(start)} · {len.toFixed(1)}s
                                                </span>
                                              </span>
                                            </div>
                                            {lyricMoment && (
                                              <div className="mt-0.5 text-[10px] italic text-sf-text-muted truncate">
                                                “{lyricMoment}”
                                              </div>
                                            )}
                                            {keyframe && (
                                              <div className="mt-1 text-[10px] text-sf-text-secondary leading-snug">
                                                <span className="text-sf-text-muted">Keyframe: </span>
                                                {keyframe}
                                              </div>
                                            )}
                                            {motion && (
                                              <div className="mt-0.5 text-[10px] text-sf-text-secondary leading-snug">
                                                <span className="text-sf-text-muted">Motion: </span>
                                                {motion}
                                              </div>
                                            )}
                                            {camera && (
                                              <div className="mt-0.5 text-[10px] text-sf-text-muted leading-snug">
                                                <span>Camera: </span>
                                                <span className="font-mono text-sf-text-secondary">{camera}</span>
                                              </div>
                                            )}
                                          </div>
                                        )
                                      })}
                                    </div>
                                  )}
                                </div>
                              )
                            })()}
                          <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/45 p-3">
                            <button
                              type="button"
                              onClick={() => setDirectorFormatExpanded((prev) => !prev)}
                              className="flex w-full items-center justify-between gap-2 text-left"
                            >
                              <span className="text-[10px] uppercase tracking-wider text-yellow-400">Recommended Director Format (Music Video)</span>
                              {directorFormatExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-sf-text-muted" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-sf-text-muted" />
                              )}
                            </button>
                            {directorFormatExpanded && (
                              <>
                                <div className="mt-1 text-[10px] text-sf-text-muted">
                                  Ask your AI to return this exact structure. Each Shot block becomes one generated video clip. <span className="font-mono text-sf-text-secondary">Start at:</span>, Lyric moment, Artist, and Shot type are music-video-only fields; everything else mirrors the ad format. The "Copy LLM Prompt" button assembles this plus your cast, lyrics, and SRT — hand it to Claude/GPT/Gemini and paste the result back.
                                </div>
                                <textarea
                                  readOnly
                                  value={MUSIC_VIDEO_SCRIPT_TEMPLATE}
                                  rows={16}
                                  spellCheck={false}
                                  onFocus={(event) => event.target.select()}
                                  onClick={(event) => event.target.select()}
                                  className="mt-2 w-full resize-y overflow-auto rounded border border-sf-dark-700 bg-sf-dark-900/70 p-2 font-mono text-[10px] leading-5 text-sf-text-secondary focus:outline-none focus:border-sf-accent"
                                />
                              </>
                            )}
                          </div>
                        </div>

                        {yoloMusicActiveTargetPlanWarnings.length > 0 && (
                          <div className="rounded-lg border border-yellow-500/40 bg-yellow-500/10 px-3 py-2">
                            <div className="text-[10px] uppercase tracking-wider text-yellow-400">
                              Planner warnings ({yoloMusicActiveTargetPlanWarnings.length})
                            </div>
                            <ul className="mt-1 space-y-0.5">
                              {yoloMusicActiveTargetPlanWarnings.slice(0, 6).map((warning, idx) => (
                                <li
                                  key={`mv-warning-${idx}`}
                                  className="text-[11px] text-yellow-200/90 leading-snug"
                                >
                                  {warning?.message || String(warning)}
                                </li>
                              ))}
                              {yoloMusicActiveTargetPlanWarnings.length > 6 && (
                                <li className="text-[10px] text-yellow-200/60">
                                  …and {yoloMusicActiveTargetPlanWarnings.length - 6} more. Fix the highlighted rows and rebuild the plan.
                                </li>
                              )}
                            </ul>
                            <div className="mt-1 text-[10px] text-yellow-200/60">
                              These are advisory — the plan still built, but those shots fell back to the default cast member (or no reference at all).
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {directorSubTab === 'plan-script' && !isYoloMusicMode && (
                      <>
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Ad Script</label>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!yoloScript.trim()) {
                                    setYoloScript(DIRECTOR_SCRIPT_TEMPLATE)
                                  } else if (window.confirm('Replace the current ad script with the template?')) {
                                    setYoloScript(DIRECTOR_SCRIPT_TEMPLATE)
                                  }
                                }}
                                className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                              >
                                Start from template
                              </button>
                              <button
                                type="button"
                                onClick={() => { void copyTextToClipboard(DIRECTOR_SCRIPT_TEMPLATE) }}
                                className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                              >
                                Copy Template
                              </button>
                              <button
                                type="button"
                                onClick={handleInsertAdNativeTextClips}
                                disabled={yoloAdNativeTextEntries.length === 0}
                                title={yoloAdNativeTextEntries.length === 0 ? 'Build a plan with Text overlay or End card fields first' : 'Insert text-overlay and end-card fields as timeline text clips'}
                                className={`px-2 py-1 rounded border text-[10px] transition-colors ${
                                  yoloAdNativeTextEntries.length === 0
                                    ? 'border-sf-dark-600 text-sf-text-muted cursor-not-allowed'
                                    : 'border-sf-accent/50 bg-sf-accent/10 text-sf-accent hover:bg-sf-accent/20'
                                }`}
                              >
                                Insert Text Cards
                              </button>
                            </div>
                          </div>
                          <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/35 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Ad shot control chips</div>
                                <p className="mt-1 text-[10px] text-sf-text-muted">
                                  Click a chip to append valid ad director-format lines to the current script.
                                </p>
                              </div>
                              <span className="rounded-full border border-sf-dark-600 bg-sf-dark-900 px-2 py-0.5 text-[10px] text-sf-text-muted">
                                Commercial grammar
                              </span>
                            </div>
                            {[
                              { label: 'Commercial beat', options: YOLO_AD_COMMERCIAL_BEAT_OPTIONS },
                              { label: 'Product view', options: YOLO_AD_PRODUCT_VIEW_OPTIONS },
                              { label: 'Camera', options: YOLO_AD_CAMERA_CHIP_OPTIONS },
                              { label: 'Energy', options: YOLO_AD_ENERGY_OPTIONS },
                              { label: 'Talent', options: YOLO_AD_TALENT_MODE_OPTIONS },
                            ].map((group) => (
                              <div key={`ad-chip-group-${group.label}`} className="mt-3">
                                <div className="mb-1 text-[10px] uppercase tracking-wider text-sf-text-muted">{group.label}</div>
                                <div className="flex flex-wrap gap-1">
                                  {group.options.map((option) => (
                                    <button
                                      key={`ad-chip-${group.label}-${option.id}`}
                                      type="button"
                                      onClick={() => handleAdScriptQuickChip(option.scriptLine)}
                                      className="rounded-full border border-sf-dark-600 bg-sf-dark-900/70 px-2 py-1 text-[10px] text-sf-text-secondary transition-colors hover:border-sf-accent/60 hover:text-sf-text-primary hover:bg-sf-accent/10"
                                      title={option.scriptLine}
                                    >
                                      {option.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                          <textarea
                            value={yoloScript}
                            onChange={e => setYoloScript(e.target.value)}
                            rows={12}
                            className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y"
                            placeholder="Paste your director script here. Recommended: Scene 1 + Scene context + Shot 1 + Ad beat + Product mode + Talent mode + Shot type + Keyframe prompt + Motion prompt + Camera + Text overlay / End card + Duration."
                          />
                          <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-800/45 p-3">
                            <button
                              type="button"
                              onClick={() => setDirectorFormatExpanded((prev) => !prev)}
                              className="flex w-full items-center justify-between gap-2 text-left"
                            >
                              <span className="text-[10px] uppercase tracking-wider text-yellow-400">Recommended Director Format</span>
                              {directorFormatExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-sf-text-muted" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-sf-text-muted" />
                              )}
                            </button>
                            {directorFormatExpanded && (
                              <>
                                <div className="mt-1 text-[10px] text-sf-text-muted">
                                  Ask your AI to return this exact structure. Director Mode uses commercial beat, product mode, talent mode, dialogue, text overlay, end card, prompts, camera notes, and duration when present. Text-heavy fields should become editor-native text clips, not AI-rendered typography.
                                </div>
                                <textarea
                                  readOnly
                                  value={DIRECTOR_SCRIPT_TEMPLATE}
                                  rows={14}
                                  spellCheck={false}
                                  onFocus={(event) => event.target.select()}
                                  onClick={(event) => event.target.select()}
                                  className="mt-2 w-full resize-y overflow-auto rounded border border-sf-dark-700 bg-sf-dark-900/70 p-2 font-mono text-[10px] leading-5 text-sf-text-secondary focus:outline-none focus:border-sf-accent"
                                />
                              </>
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Style / Brand Notes (optional)</label>
                          <textarea
                            value={yoloStyleNotes}
                            onChange={e => setYoloStyleNotes(sanitizeDirectorStyleNotesInput(e.target.value))}
                            rows={3}
                            className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded-lg px-3 py-2 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y"
                            placeholder="e.g. premium skincare brand, warm daylight, soft contrast, modern typography."
                          />
                          <div className="mt-1 text-[10px] text-sf-text-muted">
                            Build/Rebuild Plan combines these notes with the product, brand, model, format, and platform controls above.
                          </div>
                        </div>
                      </>
                    )}

                    {directorSubTab === 'setup' && isYoloMusicMode && (
                      <>
                        {/*
                          Music Video setup — simplified vs Ad. We only need song
                          length, keyframe quality, and a heads-up that the video
                          pass workflow is fixed (LTX 2.3 audio-conditioned).
                        */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Song Length</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Total song duration in seconds. Used to estimate each shot's position
                              in the song when a Lyric moment is declared in the script. Shot count is
                              driven entirely by the director script — one "Shot N:" block = one clip.
                            </p>
                            <div className="mt-2">
                              <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Song Duration (s)</label>
                              <input
                                type="number"
                                min={5}
                                max={600}
                                value={yoloMusicTargetDuration}
                                onChange={e => setYoloMusicTargetDuration(Number(e.target.value) || 30)}
                                className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                              />
                            </div>
                          </div>

                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Quality</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Picks the keyframe (still) workflow. The video pass is fixed to the
                              LTX 2.3 audio-conditioned workflow because lip-sync grounding only
                              works there.
                            </p>
                            <div className="mt-2 grid grid-cols-3 gap-1">
                              {['draft', 'balanced', 'premium'].map((profileId) => {
                                const isSelected = yoloMusicQualityProfile === profileId
                                return (
                                  <button
                                    key={`mv-quality-${profileId}`}
                                    type="button"
                                    onClick={() => setYoloMusicQualityProfile(profileId)}
                                    className={`rounded px-2 py-1.5 text-[10px] transition-colors capitalize ${
                                      isSelected
                                        ? 'bg-sf-accent text-white'
                                        : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                    }`}
                                  >
                                    {profileId}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="p-3 rounded-lg border border-amber-500/25 bg-amber-500/10">
                          <div className="text-[10px] uppercase tracking-[0.14em] text-amber-300 font-semibold">Heads up</div>
                          <div className="mt-1 text-[10px] text-sf-text-secondary leading-relaxed">
                            The Music Video video pass always runs the LTX 2.3 audio-conditioned
                            workflow locally (requires ~24GB VRAM). Cloud upscaling is available
                            after the fact via the Assets panel.
                          </div>
                        </div>
                      </>
                    )}

                    {directorSubTab === 'setup' && !isYoloMusicMode && (
                      <>
                        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 items-stretch">
                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Product / Brand</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Product and brand details become global prompt anchors and native end-card defaults.
                            </p>
                            <div className="mt-2 grid grid-cols-1 gap-2">
                              <input
                                type="text"
                                value={yoloAdBrandName}
                                onChange={e => setYoloAdBrandName(e.target.value)}
                                placeholder="Brand name"
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              />
                              <input
                                type="text"
                                value={yoloAdProductName}
                                onChange={e => setYoloAdProductName(e.target.value)}
                                placeholder="Product name"
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              />
                              <input
                                type="text"
                                value={yoloAdColorPalette}
                                onChange={e => setYoloAdColorPalette(e.target.value)}
                                placeholder="Color palette (e.g. coral, cream, teal)"
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              />
                              <textarea
                                value={yoloAdLogoConstraints}
                                onChange={e => setYoloAdLogoConstraints(e.target.value)}
                                rows={2}
                                placeholder="Logo/text constraints, claims, disclaimer rules..."
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent resize-y"
                              />
                            </div>
                          </div>

                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Talent / Voice</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Spokesperson and testimonial shots can use this voiceover with the audio-conditioned LTX route.
                            </p>
                            <div className="mt-2 grid grid-cols-1 gap-2">
                              <input
                                type="text"
                                value={yoloAdSpokespersonRole}
                                onChange={e => setYoloAdSpokespersonRole(e.target.value)}
                                placeholder="Role (e.g. founder, customer, hand model)"
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              />
                              <input
                                type="text"
                                value={yoloAdWardrobeNotes}
                                onChange={e => setYoloAdWardrobeNotes(e.target.value)}
                                placeholder="Wardrobe / identity notes"
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              />
                              <select
                                value={yoloAdVoiceoverAssetId || ''}
                                onChange={e => setYoloAdVoiceoverAssetId(e.target.value || null)}
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              >
                                <option value="">Voiceover/dialogue audio (none)</option>
                                {assets.filter((asset) => asset?.type === 'audio').map((asset) => (
                                  <option key={`ad-voiceover-${asset.id}`} value={asset.id}>{asset.name}</option>
                                ))}
                              </select>
                              {yoloAdVoiceoverAsset && (
                                <div className="text-[10px] text-emerald-400">
                                  Voiceover selected: {yoloAdVoiceoverAsset.name}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Format / Platform</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Choose the commercial pattern and delivery shape before building the script.
                            </p>
                            <div className="mt-2 grid grid-cols-1 gap-2">
                              <select
                                value={yoloAdFormatPreset}
                                onChange={e => handleAdFormatPresetChange(e.target.value)}
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              >
                                {YOLO_AD_FORMAT_PRESETS.map((preset) => (
                                  <option key={`ad-format-${preset.id}`} value={preset.id}>{preset.label}</option>
                                ))}
                              </select>
                              <div className="text-[10px] text-sf-text-muted">
                                {yoloSelectedAdFormatPreset?.description || ''}
                              </div>
                              <select
                                value={yoloAdPlatformPreset}
                                onChange={e => handleAdPlatformPresetChange(e.target.value)}
                                className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                              >
                                {YOLO_AD_PLATFORM_PRESETS.map((preset) => (
                                  <option key={`ad-platform-${preset.id}`} value={preset.id}>{preset.label}</option>
                                ))}
                              </select>
                              <div className="flex flex-wrap gap-1">
                                {(yoloSelectedAdPlatformPreset?.durationPresets || [6, 15, 30, 60]).map((seconds) => (
                                  <button
                                    key={`ad-duration-preset-${seconds}`}
                                    type="button"
                                    onClick={() => setYoloTargetDuration(seconds)}
                                    className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                      yoloTargetDuration === seconds
                                        ? 'bg-sf-accent text-white'
                                        : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                    }`}
                                  >
                                    {seconds}s
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Structure</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Set ad length and shot density first.
                            </p>
                            <div className="mt-2 grid grid-cols-2 gap-3">
                              <div>
                                <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Target Duration (s)</label>
                                <input
                                  type="number"
                                  min={5}
                                  max={300}
                                  value={yoloTargetDuration}
                                  onChange={e => setYoloTargetDuration(Number(e.target.value) || 5)}
                                  className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Shots Per Scene</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={12}
                                  value={yoloShotsPerScene}
                                  onChange={e => setYoloShotsPerScene(Number(e.target.value) || 1)}
                                  className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Angles Per Shot</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={8}
                                  value={yoloAnglesPerShot}
                                  onChange={e => setYoloAnglesPerShot(Number(e.target.value) || 1)}
                                  className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Takes Per Angle</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={4}
                                  value={yoloTakesPerAngle}
                                  onChange={e => setYoloTakesPerAngle(Number(e.target.value) || 1)}
                                  className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="h-full p-3 rounded-lg bg-sf-dark-800/45 border border-sf-dark-700">
                            <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Quality</div>
                            <p className="mt-1 text-[10px] text-sf-text-muted">
                              Choose speed versus fidelity.
                            </p>
                            <div className="mt-2 grid grid-cols-1 gap-2 lg:grid-cols-2">
                              <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/35 px-2 py-1.5">
                                <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Keyframes (Images)</div>
                                <div className="mt-1 grid grid-cols-2 gap-1 rounded border border-sf-dark-700 bg-sf-dark-900/40 p-0.5">
                                  {yoloAdRuntimeOptions.map((runtimeOption) => {
                                    const isSelected = yoloStoryboardProfileRuntime === runtimeOption.id
                                    return (
                                      <button
                                        key={`storyboard-${runtimeOption.id}`}
                                        type="button"
                                        onClick={() => setYoloAdStoryboardSource(runtimeOption.id)}
                                        className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                          isSelected
                                            ? 'bg-sf-accent text-white'
                                            : 'text-sf-text-muted hover:text-sf-text-primary hover:bg-sf-dark-800'
                                        }`}
                                      >
                                        {runtimeOption.label}
                                      </button>
                                    )
                                  })}
                                </div>
                                {yoloStoryboardUsesCloudTier ? (
                                  <>
                                    <div className="mt-1 text-[10px] text-sf-text-muted uppercase tracking-wider">Cloud Tier</div>
                                    <div className="mt-0.5 grid grid-cols-2 gap-1">
                                      {yoloStoryboardTierOptions.map((tierOption) => {
                                        const isSelectedTier = yoloNormalizedAdStoryboardTier === tierOption.id
                                        return (
                                          <button
                                            key={`storyboard-tier-${tierOption.id}`}
                                            type="button"
                                            onClick={() => setYoloAdStoryboardTier(tierOption.id)}
                                            className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                              isSelectedTier
                                                ? 'bg-sf-accent text-white'
                                                : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                            }`}
                                          >
                                            {tierOption.label}
                                          </button>
                                        )
                                      })}
                                    </div>
                                    <div className="mt-1 text-[10px] text-sf-text-muted">
                                      Workflow: <span className="text-sf-text-secondary">{yoloSelectedAdStageRouting?.imageLabel || getWorkflowDisplayLabel(yoloStoryboardWorkflowId)}</span>
                                    </div>
                                  </>
                                ) : (
                                  <div className="mt-1 text-[10px] text-sf-text-muted">
                                    Local workflow: <span className="text-sf-text-secondary">{yoloSelectedAdStageRouting?.imageLabel || getWorkflowDisplayLabel(yoloStoryboardWorkflowId)}</span>
                                  </div>
                                )}
                              </div>

                              <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/35 px-2 py-1.5">
                                <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Video</div>
                                <div className="mt-1 grid grid-cols-2 gap-1 rounded border border-sf-dark-700 bg-sf-dark-900/40 p-0.5">
                                  {yoloAdRuntimeOptions.map((runtimeOption) => {
                                    const isSelected = yoloVideoProfileRuntime === runtimeOption.id
                                    return (
                                      <button
                                        key={`video-${runtimeOption.id}`}
                                        type="button"
                                        onClick={() => setYoloAdVideoSource(runtimeOption.id)}
                                        className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                          isSelected
                                            ? 'bg-sf-accent text-white'
                                            : 'text-sf-text-muted hover:text-sf-text-primary hover:bg-sf-dark-800'
                                        }`}
                                      >
                                        {runtimeOption.label}
                                      </button>
                                    )
                                  })}
                                </div>
                                {yoloVideoUsesCloudTier ? (
                                  <>
                                    <div className="mt-1 text-[10px] text-sf-text-muted uppercase tracking-wider">Cloud Tier</div>
                                    <div className="mt-0.5 grid grid-cols-2 gap-1">
                                      {yoloVideoTierOptions.map((tierOption) => {
                                        const isSelectedTier = yoloNormalizedAdVideoTier === tierOption.id
                                        return (
                                          <button
                                            key={`video-tier-${tierOption.id}`}
                                            type="button"
                                            onClick={() => setYoloAdVideoTier(tierOption.id)}
                                            className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                              isSelectedTier
                                                ? 'bg-sf-accent text-white'
                                                : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                            }`}
                                          >
                                            {tierOption.label}
                                          </button>
                                        )
                                      })}
                                    </div>
                                    <div className="mt-1 text-[10px] text-sf-text-muted">
                                      Workflow: <span className="text-sf-text-secondary">{yoloSelectedAdStageRouting?.videoLabel || getWorkflowDisplayLabel(yoloDefaultVideoWorkflowId)}</span>
                                    </div>
                                  </>
                                ) : (
                                  <div className="mt-2 rounded-lg border border-sf-dark-700 bg-sf-dark-900/40 p-2">
                                    <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Local Video Model</div>
                                    <div className="mt-1 grid grid-cols-2 gap-1">
                                      {YOLO_AD_LOCAL_VIDEO_WORKFLOW_OPTIONS.map((option) => {
                                        const isSelected = yoloAdLocalVideoWorkflowId === option.id
                                        return (
                                          <button
                                            key={`ad-local-video-${option.id}`}
                                            type="button"
                                            onClick={() => setYoloAdLocalVideoWorkflowId(option.id)}
                                            title={option.description}
                                            className={`rounded px-2 py-1 text-[10px] transition-colors ${
                                              isSelected
                                                ? 'bg-sf-accent text-white'
                                                : 'border border-sf-dark-600 text-sf-text-muted hover:text-sf-text-primary hover:border-sf-dark-500'
                                            }`}
                                          >
                                            {option.label}
                                          </button>
                                        )
                                      })}
                                    </div>
                                    <div className="mt-1 text-[10px] text-sf-text-muted">
                                      {yoloAdSelectedLocalVideoWorkflow?.description || ''}
                                    </div>
                                    <div className="mt-1 text-[10px] text-sf-text-muted">
                                      Current: <span className="text-sf-text-secondary">{yoloSelectedAdStageRouting?.videoLabel || getWorkflowDisplayLabel(yoloDefaultVideoWorkflowId)}</span>
                                    </div>
                                  </div>
                                )}
                                <div className="mt-2">
                                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">FPS</label>
                                  <select
                                    value={yoloVideoFps}
                                    onChange={e => setYoloVideoFps(Number(e.target.value) || 24)}
                                    className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                  >
                                    {DIRECTOR_VIDEO_FPS_OPTIONS.map((fpsOption) => (
                                      <option key={`director-video-fps-${fpsOption}`} value={fpsOption}>
                                        {fpsOption} fps
                                      </option>
                                    ))}
                                  </select>
                                  <div className="mt-1 text-[10px] text-sf-text-muted">
                                    {yoloSelectedVideoWorkflowSupportsCustomFps
                                      ? 'Applied to local renders (LTX 2.3 / WAN 2.2) in Director Mode.'
                                      : 'Cloud video providers may use their own output FPS and ignore this setting.'}
                                  </div>
                                </div>
                              </div>
                            </div>

                          </div>
                        </div>

                        <div className="p-3 rounded-lg bg-sf-dark-800/70 border border-sf-dark-700">
                          <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Set References (optional)</label>
                          <p className="mt-1 text-[10px] text-sf-text-muted">
                            Add a product image and/or model image to keep ad identity consistent across keyframe shots.
                          </p>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <select
                              value={yoloAdProductAssetId || ''}
                              onChange={e => setYoloAdProductAssetId(e.target.value || null)}
                              className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                            >
                              <option value="">Product image (none)</option>
                              {assets.filter((asset) => asset.type === 'image').map((asset) => (
                                <option key={asset.id} value={asset.id}>{asset.name}</option>
                              ))}
                            </select>
                            <select
                              value={yoloAdModelAssetId || ''}
                              onChange={e => setYoloAdModelAssetId(e.target.value || null)}
                              className="w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1.5 text-xs text-sf-text-primary focus:outline-none focus:border-sf-accent"
                            >
                              <option value="">Model image (none)</option>
                              {assets.filter((asset) => asset.type === 'image').map((asset) => (
                                <option key={asset.id} value={asset.id}>{asset.name}</option>
                              ))}
                            </select>
                          </div>
                          <div className="mt-2">
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Consistency Strength</label>
                            <select
                              value={yoloAdConsistency}
                              onChange={e => setYoloAdConsistency(e.target.value)}
                              className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                            >
                              {Object.entries(YOLO_AD_REFERENCE_CONSISTENCY_OPTIONS).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                              ))}
                            </select>
                            {yoloAdHasReferenceAnchors && !yoloStoryboardSupportsReferenceAnchors && (
                              <div className="mt-1 text-[10px] text-yellow-400">
                                The selected keyframe workflow does not support product/model anchors.
                              </div>
                            )}
                          </div>
                        </div>
                      </>
                    )}

                    {directorSubTab === 'setup' && (
                  <>
                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/50 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">{DIRECTOR_MODE_BETA_LABEL} dependencies</div>
                        <button
                          type="button"
                          onClick={() => {
                            void runYoloDependencySnapshotCheck()
                          }}
                          disabled={!isConnected || yoloDependencyPanel.status === 'checking' || yoloDependencyCheckInProgress}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] border transition-colors ${
                            !isConnected || yoloDependencyPanel.status === 'checking' || yoloDependencyCheckInProgress
                              ? 'border-sf-dark-600 text-sf-text-muted cursor-not-allowed'
                              : 'border-sf-dark-500 text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400'
                          }`}
                        >
                          <RefreshCw className={`w-3 h-3 ${
                            yoloDependencyPanel.status === 'checking' || yoloDependencyCheckInProgress ? 'animate-spin' : ''
                          }`} />
                          Re-check
                        </button>
                      </div>

                      {yoloDependencyPanel.status === 'offline' && (
                        <div className="mt-2 text-[10px] text-yellow-400">ComfyUI is offline. Start ComfyUI to verify dependencies.</div>
                      )}
                      {yoloDependencyPanel.status === 'checking' && (
                        <div className="mt-2 text-[10px] text-yellow-400">Checking storyboard/video workflow dependencies...</div>
                      )}
                      {yoloDependencyPanel.status === 'error' && (
                        <div className="mt-2 text-[10px] text-sf-error">
                          Dependency check failed{yoloDependencyPanel.error ? ` (${yoloDependencyPanel.error})` : ''}.
                        </div>
                      )}

                      <div className="mt-2 space-y-1.5">
                        {yoloDependencyWorkflowIds.map((workflow) => {
                          const result = yoloDependencyPanel.byWorkflow?.[workflow]
                          const isMissing = Boolean(result?.hasPack && result?.hasBlockingIssues)
                          const rowStatus = !result
                            ? (yoloDependencyPanel.status === 'checking' ? 'Checking...' : 'Not checked')
                            : result.status === 'error'
                              ? 'Check failed'
                              : result.status === 'no-pack' || !result.hasPack
                                ? 'No manifest'
                                : isMissing
                                  ? 'Missing required'
                                  : result.status === 'partial'
                                    ? 'Partially verified'
                                    : 'Ready'
                          const rowToneClass = isMissing
                            ? 'text-sf-error'
                            : result?.status === 'partial'
                              ? 'text-yellow-400'
                              : result?.status === 'ready'
                                ? 'text-green-400'
                                : 'text-sf-text-muted'

                          return (
                            <details key={workflow} open={isMissing} className="rounded border border-sf-dark-700 bg-sf-dark-900/50 px-2 py-1">
                              <summary className="cursor-pointer list-none flex items-center justify-between gap-2 text-[10px]">
                                <span className="text-sf-text-secondary truncate">{getWorkflowDisplayLabel(workflow)}</span>
                                <span className={rowToneClass}>{rowStatus}</span>
                              </summary>

                              {result && (
                                <div className="mt-1.5 space-y-1 text-[10px]">
                                  {result.missingNodes?.length > 0 && (
                                    <div>
                                      <div className="text-sf-text-muted mb-0.5">Missing nodes</div>
                                      <div className="space-y-0.5">
                                        {result.missingNodes.map((node) => (
                                          <div key={node.classType} className="text-sf-error break-all">{node.classType}</div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {result.missingModels?.length > 0 && (
                                    <div>
                                      <div className="text-sf-text-muted mb-0.5">Missing models</div>
                                      <div className="space-y-0.5">
                                        {result.missingModels.map((model) => (
                                          <div key={`${model.classType}:${model.inputKey}:${model.filename}`} className="text-sf-error break-all">
                                            {model.filename}
                                            {model.targetSubdir ? (
                                              <span className="text-sf-text-muted">{` -> ComfyUI/models/${model.targetSubdir}`}</span>
                                            ) : null}
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {result.missingAuth && (
                                    <div className="flex items-center justify-between gap-2 rounded border border-yellow-400/30 bg-yellow-400/5 px-2 py-1.5">
                                      <div className="flex items-center gap-1.5 text-yellow-300">
                                        <KeyRound className="h-3 w-3" />
                                        <span>Cloud API key needed</span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(event) => { event.stopPropagation(); setApiKeyDialogOpen(true) }}
                                        className="rounded bg-sf-accent px-2 py-0.5 text-[10px] font-medium text-white transition-colors hover:bg-sf-accent/90"
                                      >
                                        Set up key
                                      </button>
                                    </div>
                                  )}

                                  {result.hasPriceMetadata && (
                                    <div>
                                      <div className="text-sf-text-muted mb-0.5">Price metadata</div>
                                      {result.estimatedCredits ? (
                                        <div className="text-amber-300">
                                          Estimated per run: {formatCreditsRange(result.estimatedCredits, 1)}
                                        </div>
                                      ) : (
                                        <div className="text-yellow-400">
                                          Price badge found, but numeric credits could not be parsed.
                                        </div>
                                      )}
                                      {result.badgeSummaries?.slice(0, 2).map((entry, idx) => (
                                        <div key={`${entry.classType}:${idx}`} className="text-sf-text-muted break-all">
                                          {entry.classType}: {entry.text}
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {result.unresolvedModels?.length > 0 && result.status !== 'missing' && (
                                    <div className="text-yellow-400">
                                      {result.unresolvedModels.length} model check(s) could not be auto-verified.
                                    </div>
                                  )}
                                </div>
                              )}
                            </details>
                          )
                        })}
                      </div>
                    </div>

                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/50 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">Cloud credits (estimate)</div>
                      </div>

                      <div className="mt-2 text-[10px] text-sf-text-secondary space-y-1.5">
                        {yoloCloudCreditRows.map((row) => {
                          const runCountLabel = `${Math.max(0, Number(row.runCount) || 0)} run${Math.max(0, Number(row.runCount) || 0) === 1 ? '' : 's'}`
                          const lineLabel = `${row.stageLabel} (${row.workflowLabel})`
                          if (!row.isCloud) {
                            return (
                              <div key={row.id} className="flex items-center justify-between gap-2">
                                <span className="truncate">{lineLabel}</span>
                                <span className="text-sf-text-muted">Local (no credits)</span>
                              </div>
                            )
                          }
                          if (row.estimatedCredits) {
                            return (
                              <div key={row.id} className="space-y-0.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate">{lineLabel}</span>
                                  <span className="flex items-center gap-1 text-amber-300 whitespace-nowrap">
                                    <span>
                                      {formatCreditsRange(row.estimatedCredits, 1)} / run
                                      <span className="text-sf-text-muted"> ({formatUsdRangeFromCredits(row.estimatedCredits, 1)} / run)</span>
                                    </span>
                                    {row.hasPriceMetadata && (
                                      <span className="text-yellow-400">(dynamic pricing)</span>
                                    )}
                                  </span>
                                </div>
                                <div className="text-sf-text-muted">
                                  Plan ({runCountLabel}): {formatCreditsRange(row.estimatedCredits, row.runCount)} ({formatUsdRangeFromCredits(row.estimatedCredits, row.runCount)})
                                </div>
                              </div>
                            )
                          }
                          return (
                            <div key={row.id} className="flex items-center justify-between gap-2">
                              <span className="truncate">{lineLabel}</span>
                              <span className="text-yellow-400">
                                {row.hasPriceMetadata ? 'Dynamic pricing (estimate unavailable)' : 'No credit metadata'}
                              </span>
                            </div>
                          )
                        })}

                        {yoloCloudCreditProjection.hasAnyCloudRows ? (
                          <div className="pt-1.5 border-t border-sf-dark-700">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sf-text-muted">Projected cloud total (current plan)</span>
                              <span className="text-amber-300">
                                {yoloCloudCreditProjection.hasKnownCloudEstimates
                                  ? (
                                    yoloCloudCreditProjection.hasUnknownCloudEstimates
                                      ? `${formatCreditsRange({ min: yoloCloudCreditProjection.minTotal, max: yoloCloudCreditProjection.maxTotal }, 1)} (${formatUsdRangeFromCredits({ min: yoloCloudCreditProjection.minTotal, max: yoloCloudCreditProjection.maxTotal }, 1)}) + unknown`
                                      : `${formatCreditsRange({ min: yoloCloudCreditProjection.minTotal, max: yoloCloudCreditProjection.maxTotal }, 1)} (${formatUsdRangeFromCredits({ min: yoloCloudCreditProjection.minTotal, max: yoloCloudCreditProjection.maxTotal }, 1)})`
                                  )
                                  : 'Unknown'}
                              </span>
                            </div>
                            {yoloCloudCreditProjection.hasUnknownCloudEstimates && (
                              <div className="mt-0.5 text-yellow-400">
                                Some selected cloud workflows have unknown credit estimates.
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="pt-1.5 border-t border-sf-dark-700 text-sf-text-muted">
                            No cloud workflows selected.
                          </div>
                        )}
                      </div>

                      <div className="mt-2 text-[9px] text-sf-text-muted">
                        Estimates are derived from workflow node price metadata when available. USD values use 211 credits = $1. Final billing can vary by runtime provider settings.
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDirectorSubTab('plan-script')}
                      className="w-full px-3 py-2 rounded-lg bg-sf-accent hover:bg-sf-accent-hover text-white text-xs"
                    >
                      Next: Script
                    </button>
                  </>
                )}

                    {directorSubTab === 'plan-script' && (
                  <>
                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={handleBuildActiveYoloPlan}
                        className="px-3 py-2 rounded-lg bg-sf-accent hover:bg-sf-accent-hover text-white text-xs"
                      >
                        {(() => {
                          const isAltActive = isYoloMusicMode && !yoloMusicIsMasterActive
                          const verb = yoloActivePlanIsStale ? 'Rebuild' : 'Build'
                          if (isAltActive) {
                            const passName = getMusicVideoPassDisplayName(yoloMusicActiveAltScript.passType)
                            return `${verb} Plan — ${passName}${yoloMusicActiveAltScript.label ? `: ${yoloMusicActiveAltScript.label}` : ''}`
                          }
                          return `${verb} Plan`
                        })()}
                      </button>
                      <div className="text-[10px] text-sf-text-muted">
                        {(() => {
                          const isAltActive = isYoloMusicMode && !yoloMusicIsMasterActive
                          if (yoloActivePlanIsStale) {
                            return isAltActive
                              ? 'This alt pass\u2019s script or the shared settings changed since the last build. Rebuild to refresh its shots.'
                              : 'Your script or reference settings changed since the last build. Rebuild the plan to refresh all keyframe and video prompts.'
                          }
                          return isAltActive
                            ? 'Each alt pass keeps its own plan. Build it, then continue into Storyboard / Keyframes / Videos to generate just this pass.'
                            : 'Build plan, then continue through Keyframes and Videos for batch generation.'
                        })()}
                      </div>
                    </div>

                  </>
                )}

                    {(isYoloStillsStep || isYoloVideoStep) && (
                  yoloCanEditScenes ? (
                  <div className="space-y-3">
                    {yoloDependencyCheckInProgress && (
                      <div className="text-[10px] text-yellow-400">Checking {DIRECTOR_MODE_BETA_LABEL} workflow dependencies...</div>
                    )}

                    {isYoloMusicMode && (() => {
                      // Active-pass banner — always visible on the Keyframes/Videos
                      // steps so the user never has to guess which pass they're
                      // editing. Renders the full pass switcher (Master + every
                      // alt) so the user can pivot between any pass without
                      // bouncing back to the Script step first.
                      //
                      // The banner also flips border/tone between neutral
                      // (master) and accent (alt) so a quick glance confirms
                      // whether the current view is the backbone performance or
                      // an editorial alt pass.
                      const isAltActive = !yoloMusicIsMasterActive
                      const tone = isAltActive
                        ? 'border-sf-accent/60 bg-sf-accent/10'
                        : 'border-sf-dark-700 bg-sf-dark-800/60'
                      return (
                        <div className={`rounded-lg border ${tone} px-3 py-2`}>
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="text-[10px] uppercase tracking-wider text-sf-text-muted whitespace-nowrap">
                                Editing pass:
                              </span>
                              {renderPassTabStrip('compact')}
                            </div>
                            <button
                              type="button"
                              onClick={() => setDirectorSubTab('plan-script')}
                              className="text-[10px] px-2 py-1 rounded bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary hover:text-sf-text-primary flex-shrink-0"
                              title="Jump to the Script step for the active pass"
                            >
                              Edit script
                            </button>
                          </div>
                        </div>
                      )
                    })()}

                    <div className="p-3 rounded-lg bg-sf-dark-800/70 border border-sf-dark-700 text-xs text-sf-text-secondary">
                      <div className="font-medium text-sf-text-primary mb-1">{yoloModeLabel} Plan Status</div>
                      <div>Scenes: {yoloSceneCount}</div>
                      <div>Planned variants: {yoloVariants.length}</div>
                      <div>Queue variants: {yoloQueueVariants.length}</div>
                      <div>Keyframes ready: {yoloStoryboardReadyCount} / {yoloQueueVariants.length}</div>
                      {yoloActivePlanIsStale && (
                        <div className="mt-1 text-yellow-300">Plan is stale. Rebuild before creating keyframes or videos.</div>
                      )}
                    </div>
                    <div className="text-[10px] text-yellow-300/90 leading-relaxed">
                      Tip: Scene text is reference-only. Refine the keyframe prompt, motion prompt, camera direction, camera preset, duration, and takes before creating keyframes or videos.
                    </div>

                  <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-4">
                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/40 p-3 h-fit sticky top-2">
                      <div className="text-[10px] text-sf-text-muted uppercase tracking-wider">Scene Navigator</div>
                      <div className="mt-2 space-y-1 max-h-[70vh] overflow-y-auto pr-1">
                        {yoloActivePlan.map((scene) => {
                          const stats = yoloSceneStats.get(scene.id) || { shotCount: 0, variantCount: 0, readyCount: 0 }
                          const isSelected = scene.id === selectedYoloSceneId
                          return (
                            <button
                              key={scene.id}
                              type="button"
                              onClick={() => setSelectedYoloSceneId(scene.id)}
                              className={`w-full text-left rounded border px-2 py-1.5 transition-colors ${
                                isSelected
                                  ? 'border-sf-accent bg-sf-accent/15 text-sf-accent'
                                  : 'border-sf-dark-700 bg-sf-dark-900/70 text-sf-text-secondary hover:border-sf-dark-500'
                              }`}
                            >
                              <div className="text-[11px] font-medium">{scene.id}</div>
                              <div className="mt-0.5 text-[9px] opacity-80">
                                Shots: {stats.shotCount}
                              </div>
                              <div className="text-[9px] opacity-80">
                                Keyframes: {stats.readyCount}/{stats.variantCount}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="space-y-3">
                      {selectedYoloScene && (
                        <div key={selectedYoloScene.id} className="p-3 rounded-lg border border-sf-dark-700 bg-sf-dark-800/40 space-y-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="text-xs font-semibold text-sf-text-primary">
                              {selectedYoloScene.id}
                              {selectedYoloSceneIndex >= 0 ? ` (${selectedYoloSceneIndex + 1}/${yoloActivePlan.length})` : ''}
                            </div>
                          </div>

                          <div>
                            <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Scene</label>
                            <div className="mt-1 w-full bg-sf-dark-900 border border-sf-dark-700 rounded px-2 py-1 text-xs text-sf-text-secondary">
                              {selectedYoloScene.contextText || selectedYoloScene.summary || selectedYoloScene.rawText || 'Scene details'}
                            </div>
                          </div>

                          <div className="space-y-2">
                            {(selectedYoloScene.shots || []).map((shot) => {
                              const hasShotStoryboardFrame = yoloQueueVariants.some((variant) => (
                                variant.sceneId === selectedYoloScene.id
                                && variant.shotId === shot.id
                                && yoloStoryboardAssetMap.has(variant.key)
                              ))
                              return (
                              <div key={shot.id} className="rounded border border-sf-dark-700 bg-sf-dark-900/70 p-2 space-y-2">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <div className="text-[11px] text-sf-text-primary">{shot.id}</div>
                                  </div>
                                  <div className="flex flex-wrap items-center justify-end gap-2">
                                    {isYoloStillsStep && (
                                      <button
                                        type="button"
                                        onClick={() => { void handleQueueYoloShotStoryboard(selectedYoloScene.id, shot.id) }}
                                        disabled={yoloDependencyCheckInProgress}
                                        className={`px-2 py-1 rounded text-[10px] whitespace-nowrap ${
                                          yoloDependencyCheckInProgress
                                            ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                            : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
                                        }`}
                                      >
                                        Create Keyframe
                                      </button>
                                    )}
                                    {isYoloVideoStep && (
                                      <button
                                        type="button"
                                        onClick={() => { void handleQueueYoloShotVideo(selectedYoloScene.id, shot.id) }}
                                        disabled={yoloDependencyCheckInProgress || !hasShotStoryboardFrame}
                                        title={!hasShotStoryboardFrame ? 'Create this shot keyframe first' : ''}
                                        className={`px-2 py-1 rounded text-[10px] whitespace-nowrap ${
                                          yoloDependencyCheckInProgress || !hasShotStoryboardFrame
                                            ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                            : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
                                        }`}
                                      >
                                        {yoloSelectedVideoWorkflowIds.length > 1 ? 'Create Shot Video (A/B)' : 'Create Shot Video'}
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  <div>
                                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Keyframe Prompt</label>
                                    <input
                                      type="text"
                                      value={shot.imageBeat || shot.beat || ''}
                                      onChange={e => handleYoloShotImageBeatChange(selectedYoloScene.id, shot.id, e.target.value)}
                                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Motion Prompt</label>
                                    <input
                                      type="text"
                                      value={shot.videoBeat || shot.beat || ''}
                                      onChange={e => handleYoloShotVideoBeatChange(selectedYoloScene.id, shot.id, e.target.value)}
                                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Camera Direction</label>
                                    <input
                                      type="text"
                                      value={shot.cameraDirection || ''}
                                      onChange={e => handleYoloShotCameraDirectionChange(selectedYoloScene.id, shot.id, e.target.value)}
                                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                      placeholder="e.g. subtle push-in, locked close-up, gentle backward tracking"
                                    />
                                  </div>
                                </div>

                                <div>
                                  <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Camera Setup Preset</label>
                                  <select
                                    value={shot.cameraPresetId || 'auto'}
                                    onChange={e => handleYoloShotCameraPresetChange(selectedYoloScene.id, shot.id, e.target.value)}
                                    className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                  >
                                    {YOLO_CAMERA_PRESET_OPTIONS.map((preset) => (
                                      <option key={preset.id} value={preset.id}>{preset.label}</option>
                                    ))}
                                  </select>
                                  <div className="mt-1 text-[10px] text-sf-text-muted">
                                    Active angles: {(shot.angles || []).join(', ')}
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Duration (s)</label>
                                    <input
                                      type="number"
                                      min={2}
                                      max={5}
                                      step={0.5}
                                      value={shot.durationSeconds}
                                      onChange={e => handleYoloShotDurationChange(selectedYoloScene.id, shot.id, e.target.value)}
                                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-sf-text-muted uppercase tracking-wider">Takes</label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={4}
                                      value={shot.takesPerAngle}
                                      onChange={e => handleYoloShotTakesChange(selectedYoloScene.id, shot.id, e.target.value)}
                                      className="mt-1 w-full bg-sf-dark-800 border border-sf-dark-600 rounded px-2 py-1 text-xs text-sf-text-primary"
                                    />
                                  </div>
                                </div>
                              </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/50 p-3">
                      <div className="text-[10px] uppercase tracking-wider text-sf-text-muted flex items-center gap-2">
                        <span>
                          {isYoloStillsStep ? 'Batch Create Keyframes (All Scenes & Shots)' : 'Batch Create Videos (All Scenes & Shots)'}
                        </span>
                        {isYoloMusicMode && yoloMusicActiveAltScript && (
                          <span
                            className="px-1.5 py-0.5 rounded bg-sf-dark-900 border border-sf-dark-600 text-[9px] tracking-wider text-sf-text-secondary normal-case"
                            title={`Generating for alt pass: ${yoloMusicActiveAltScript.label}`}
                          >
                            For: {getMusicVideoPassBadge(yoloMusicActiveAltScript.passType)} · {yoloMusicActiveAltScript.label}
                          </span>
                        )}
                        {isYoloMusicMode && !yoloMusicActiveAltScript && (
                          <span className="px-1.5 py-0.5 rounded bg-sf-dark-900 border border-sf-dark-600 text-[9px] tracking-wider text-sf-text-secondary normal-case">
                            For: Master Performance
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[10px] text-sf-text-muted">
                        {isYoloStillsStep
                          ? (
                            isYoloMusicMode
                              ? `These actions run across the full plan of the ${yoloMusicActiveAltScript ? `"${yoloMusicActiveAltScript.label}" alt` : 'Master'} pass. Generated assets will be tagged with this pass.`
                              : 'These actions run across the full plan, not just the selected shot.'
                          )
                          : `Keyframes ready: ${yoloStoryboardReadyCount}/${yoloQueueVariants.length}. Videos use keyframe images.`}
                      </div>
                      <div className={`mt-2 grid grid-cols-1 gap-2 ${isYoloStillsStep ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
                        {isYoloStillsStep ? (
                          <>
                            <button
                              type="button"
                              onClick={() => { void handleQueueYoloStoryboards() }}
                              disabled={yoloDependencyCheckInProgress}
                              title={yoloDependencyCheckInProgress
                                ? 'Wait for dependency check to finish'
                                : (isYoloMusicMode && yoloMusicActiveAltScript
                                  ? `Generate keyframes for the "${yoloMusicActiveAltScript.label}" alt pass. Assets will be tagged with this pass.`
                                  : (isYoloMusicMode
                                    ? 'Generate keyframes for the Master Performance pass.'
                                    : 'Queues still-image jobs for all shots in this plan'))}
                              className={`px-3 py-2 rounded-lg text-xs ${
                                yoloDependencyCheckInProgress
                                  ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                  : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
                              }`}
                            >
                              {isYoloMusicMode && yoloMusicActiveAltScript
                                ? `Create Keyframes [${getMusicVideoPassBadge(yoloMusicActiveAltScript.passType)}]`
                                : 'Create Keyframes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => { void handleCreateStoryboardPdf() }}
                              disabled={creatingStoryboardPdf || yoloStoryboardAssetMap.size === 0}
                              className={`px-3 py-2 rounded-lg text-xs inline-flex items-center justify-center gap-1 ${
                                creatingStoryboardPdf || yoloStoryboardAssetMap.size === 0
                                  ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                  : 'bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary'
                              }`}
                              title={yoloStoryboardAssetMap.size === 0 ? 'Generate keyframe images first' : 'Create a PDF from the latest keyframe images'}
                            >
                              {creatingStoryboardPdf && <Loader2 className="w-3 h-3 animate-spin" />}
                              {creatingStoryboardPdf ? 'Creating PDF...' : 'Create Storyboard PDF'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDirectorSubTab('video-pass')}
                              disabled={yoloStoryboardReadyCount === 0}
                              title={yoloStoryboardReadyCount === 0 ? 'Create at least one keyframe first' : 'Continue to Videos step'}
                              className={`px-3 py-2 rounded-lg text-xs ${
                                yoloStoryboardReadyCount === 0
                                  ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                  : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
                              }`}
                            >
                              Next: Videos
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setDirectorSubTab('scene-shot')}
                              className="px-3 py-2 rounded-lg text-xs bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary"
                            >
                              Back: Keyframes
                            </button>
                            <button
                              type="button"
                              onClick={() => { void handleQueueYoloVideos() }}
                              disabled={yoloDependencyCheckInProgress || yoloStoryboardReadyCount === 0}
                              title={yoloDependencyCheckInProgress
                                ? 'Wait for dependency check to finish'
                                : yoloStoryboardReadyCount === 0
                                  ? 'Create keyframes first'
                                  : (isYoloMusicMode && yoloMusicActiveAltScript
                                    ? `Generate videos for the "${yoloMusicActiveAltScript.label}" alt pass. Assets will be tagged with this pass.`
                                    : (isYoloMusicMode
                                      ? 'Generate videos for the Master Performance pass.'
                                      : 'Queues video generation jobs for all shots in this plan'))}
                              className={`px-3 py-2 rounded-lg text-xs ${
                                yoloDependencyCheckInProgress || yoloStoryboardReadyCount === 0
                                  ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                                  : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
                              }`}
                            >
                              {isYoloMusicMode && yoloMusicActiveAltScript
                                ? `Create Videos [${getMusicVideoPassBadge(yoloMusicActiveAltScript.passType)}]`
                                : 'Create Videos'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  ) : (
                    <div className="rounded-lg border border-sf-dark-700 bg-sf-dark-800/40 p-3 text-xs text-sf-text-secondary space-y-2">
                      <div className="font-medium text-sf-text-primary">Build a plan to unlock Keyframes and Videos</div>
                      <div>Go to Step 2 (Script), click Build Plan, then continue into Steps 3 and 4.</div>
                      <button
                        type="button"
                        onClick={() => setDirectorSubTab('plan-script')}
                        className="px-3 py-1.5 rounded bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary text-[11px]"
                      >
                        Go to Script
                      </button>
                    </div>
                  )
                    )}
                  </>
                )}
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right: Progress + Generate (collapsible) */}
        <div className={`${rightSidebarCollapsed ? 'w-12' : 'w-80'} flex-shrink-0 min-h-0 border-l border-sf-dark-700 bg-sf-dark-900 flex flex-col overflow-hidden transition-all duration-200`}>
          {rightSidebarCollapsed ? (
            <button
              type="button"
              onClick={() => setRightSidebarCollapsed(false)}
              className="flex flex-col items-center justify-center py-4 px-2 text-sf-text-muted hover:text-sf-text-primary hover:bg-sf-dark-800 transition-colors"
              title={t('generate.queue.expand')}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          ) : (
          <>
          <div className="flex-shrink-0 flex items-center justify-between gap-2 p-2 border-b border-sf-dark-700">
            <span className="text-[10px] text-sf-text-muted uppercase tracking-wider truncate">{t('generate.queue.title')}</span>
            <button
              type="button"
              onClick={() => setRightSidebarCollapsed(true)}
              className="p-1 rounded text-sf-text-muted hover:text-sf-text-primary hover:bg-sf-dark-700 transition-colors flex-shrink-0"
              title={t('generate.queue.collapse')}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
          <div className="flex-shrink-0 p-4 border-b border-sf-dark-700">
            <button
              onClick={handleGenerate}
              disabled={isGenerateDisabled}
              className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                isGenerateDisabled ? 'bg-sf-dark-700 text-sf-text-muted cursor-not-allowed'
                : 'bg-sf-accent hover:bg-sf-accent-hover text-white'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              {generationMode === 'yolo'
                ? t('generate.queue.keyframes', { mode: yoloModeLabel })
                : t(selectedWorkflowManifest?.outputType === 'audio' || category === 'audio'
                  ? 'generate.queue.audio'
                  : selectedWorkflowManifest?.outputType === 'image' || category === 'image'
                    ? 'generate.queue.image'
                    : 'generate.queue.video')}
            </button>
            <div className="mt-2 flex gap-2">
              {generationQueue.some(j => j.status === 'paused') && (
                <button
                  type="button"
                  onClick={handleResumeQueue}
                  className="flex-1 px-4 py-2 rounded-lg text-xs font-medium transition-colors bg-sf-accent hover:bg-sf-accent-hover text-white"
                >
                  Resume Queue
                </button>
              )}
              <button
                type="button"
                onClick={handleClearGenerationQueue}
                disabled={!hasJobs}
                className={`flex-1 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                  hasJobs
                    ? 'bg-sf-dark-700 hover:bg-sf-dark-600 text-sf-text-secondary'
                    : 'bg-sf-dark-800 text-sf-text-muted cursor-not-allowed'
                }`}
              >
                {t('generate.queue.clear')}
              </button>
            </div>

            {generationMode === 'single' && (
              <div className="mt-3 rounded-lg border border-sf-dark-600 bg-sf-dark-800/60 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[10px] uppercase tracking-wider text-sf-text-muted">{t('generate.dependencies.title')}</div>
                  <button
                    type="button"
                    onClick={() => { void runWorkflowDependencyCheck() }}
                    disabled={!isConnected || dependencyCheckInProgress}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] border transition-colors ${
                      !isConnected || dependencyCheckInProgress
                        ? 'border-sf-dark-600 text-sf-text-muted cursor-not-allowed'
                        : 'border-sf-dark-500 text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400'
                    }`}
                    title={t('generate.dependencies.recheckHelp')}
                  >
                    <RefreshCw className={`w-3 h-3 ${dependencyCheckInProgress ? 'animate-spin' : ''}`} />
                    {t('generate.dependencies.recheck')}
                  </button>
                </div>

                <div className="mt-1 text-[10px] text-sf-text-muted">{currentWorkflow?.label || workflowId}</div>

                {dependencyCheck.status === 'offline' && (
                  <div className="mt-2 text-[10px] text-yellow-400">{t('generate.dependencies.offline')}</div>
                )}

                {dependencyCheck.status === 'checking' && (
                  <div className="mt-2 text-[10px] text-yellow-400">{t('generate.dependencies.checking')}</div>
                )}

                {dependencyCheck.status === 'error' && (
                  <div className="mt-2 text-[10px] text-sf-error">
                    Could not validate dependencies ({dependencyCheck.error || 'unknown error'}).
                  </div>
                )}

                {dependencyCheck.status === 'no-pack' && (
                  <div className="mt-2 text-[10px] text-sf-text-muted">
                    No dependency manifest yet for this workflow. Queueing remains enabled.
                  </div>
                )}

                {dependencyCheck.status === 'ready' && (
                  <div className="mt-2 text-[10px] text-green-400">Ready. Required dependencies were detected.</div>
                )}

                {dependencyCheck.status === 'partial' && (
                  <div className="mt-2 text-[10px] text-yellow-400">
                    Partially verified. Some model lists were not exposed by ComfyUI, so manual verification may be needed.
                  </div>
                )}

                {dependencyCheck.status === 'missing' && (
                  <div className="mt-2 space-y-2">
                    <div className="text-[10px] text-sf-error">
                    {t('generate.dependencies.missing')}
                    </div>

                    {dependencyCheck.missingNodes.length > 0 && (
                      <div className="text-[10px]">
                        <div className="text-sf-text-muted mb-1">{t('generate.dependencies.missingNodes')}</div>
                        <div className="space-y-1">
                          {dependencyCheck.missingNodes.map((node) => (
                            <div key={node.classType} className="text-sf-error">{node.classType}</div>
                          ))}
                        </div>
                      </div>
                    )}

                    {dependencyCheck.missingModels.length > 0 && (
                      <div className="text-[10px]">
                        <div className="text-sf-text-muted mb-1">{t('generate.dependencies.missingModels')}</div>
                        <div className="space-y-1">
                          {dependencyCheck.missingModels.map((model) => (
                            <div key={`${model.classType}:${model.inputKey}:${model.filename}`} className="text-sf-error break-all">
                              {model.filename}
                              {model.targetSubdir ? (
                                <span className="text-sf-text-muted">{` -> ComfyUI/models/${model.targetSubdir}`}</span>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {dependencyCheck.missingAuth && (
                      <div className="mt-1 flex items-center justify-between gap-2 rounded border border-yellow-400/30 bg-yellow-400/5 px-2 py-1.5">
                        <div className="flex items-center gap-1.5 text-[10px] text-yellow-300">
                          <KeyRound className="h-3 w-3" />
                          <span>{t('generate.dependencies.cloudKey')}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setApiKeyDialogOpen(true)}
                          className="rounded bg-sf-accent px-2 py-0.5 text-[10px] font-medium text-white transition-colors hover:bg-sf-accent/90"
                        >
                          {t('generate.dependencies.setUpKey')}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {dependencyCheck.unresolvedModels.length > 0 && dependencyCheck.status !== 'missing' && (
                  <div className="mt-2 text-[10px] text-yellow-400">
                    {dependencyCheck.unresolvedModels.length} model check(s) could not be auto-verified from ComfyUI metadata.
                  </div>
                )}

                {(dependencyCheck.status === 'missing' || dependencyCheck.status === 'partial') && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { void handleCopyDependencyReport() }}
                      className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                    >
                      {t('generate.dependencies.copyReport')}
                    </button>
                    <button
                      type="button"
                      onClick={() => { void handleOpenCurrentWorkflowInComfyUi() }}
                      className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                    >
                      {t('generate.dependencies.loadComfy')}
                    </button>
                    {typeof onOpenWorkflowSetup === 'function' && (
                      <button
                        type="button"
                        onClick={() => onOpenWorkflowSetup()}
                        className="px-2 py-1 rounded border border-sf-dark-500 text-[10px] text-sf-text-secondary hover:text-sf-text-primary hover:border-sf-dark-400 transition-colors"
                      >
                        {t('generate.dependencies.workflowSetup')}
                      </button>
                    )}
                    {dependencyCheck.pack?.docsUrl && (
                      <a
                        href={dependencyCheck.pack.docsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[10px] text-sf-accent hover:text-sf-accent-hover"
                      >
                        {t('generate.dependencies.openRegistry')}
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            {!isConnected && (
              <div className="mt-2 text-[10px] text-sf-error text-center">{t('generate.dependencies.notRunning')}</div>
            )}

            {generationMode === 'single' && currentWorkflow?.needsImage && !selectedAsset && !frameForAI && (
              <div className="mt-2 text-[10px] text-yellow-500 text-center">{t('generate.assets.selectInput')}</div>
            )}
            {generationMode === 'yolo' && yoloQueueVariants.length === 0 && (
              <div className="mt-2 text-[10px] text-yellow-500 text-center">Build a plan first before queueing.</div>
            )}

            {formError && (
              <div className="mt-2 rounded-md border border-red-500/30 bg-red-500/10 p-2 text-left">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 text-[10px] font-semibold text-red-200">
                    Generation message
                  </div>
                  <button
                    type="button"
                    onClick={() => { void handleCopyFormError() }}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-red-300/30 bg-sf-dark-950/60 px-1.5 py-0.5 text-[9px] font-medium text-red-100 transition-colors hover:border-red-200/60 hover:text-white"
                    title="Copy this error and troubleshooting context"
                  >
                    <Copy className="h-3 w-3" />
                    {formErrorCopyStatus || 'Copy error'}
                  </button>
                </div>
                <pre className="mt-1 max-h-44 overflow-auto whitespace-pre-wrap break-words font-sans text-[10px] leading-4 text-sf-error">{formError}</pre>
                {formErrorTroubleshootingHints.length > 0 && (
                  <div className="mt-2 space-y-1 rounded border border-red-300/20 bg-sf-dark-950/50 p-2 text-[9px] leading-4 text-red-100">
                    <div className="font-semibold text-red-50">Troubleshooting hints</div>
                    {formErrorTroubleshootingHints.map((hint) => (
                      <div key={hint}>{hint}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Queue list */}
          {hasJobs && (
            <div className="p-4 border-b border-sf-dark-700 space-y-3">
              {generationQueue.map((job) => {
                const percent = Math.round(job.progress || 0)
                const isYoloAdStoryboardJob = job?.yolo?.stage === 'storyboard' && job?.yolo?.mode !== 'music'
                const referenceRoleParts = []
                if (job.referenceAssetId1) referenceRoleParts.push(isYoloAdStoryboardJob ? 'Product' : 'Ref 1')
                if (job.referenceAssetId2) referenceRoleParts.push(isYoloAdStoryboardJob ? 'Model' : 'Ref 2')
                const referenceCount = referenceRoleParts.length
                const referenceRoleLabel = referenceRoleParts.join(' + ')
                const referenceNameParts = [job.referenceAssetId1, job.referenceAssetId2]
                  .filter(Boolean)
                  .map((id) => assetNameById.get(id))
                  .filter(Boolean)
                const hasReferenceAnchors = referenceCount > 0
                const consistencyLabel = job?.yolo?.referenceConsistency
                  ? formatReferenceConsistencyLabel(job.yolo.referenceConsistency)
                  : null
                // Pass origin (music mode only). When set, render a small
                // badge so the user can see at-a-glance which pass each
                // queued job is generating for — useful while alternating
                // between master/alt builds in rapid succession.
                const jobPassType = String(job?.yolo?.pass?.type || '')
                const showJobPassBadge = jobPassType && jobPassType !== 'master'
                const jobPassBadge = showJobPassBadge ? getMusicVideoPassBadge(jobPassType) : ''
                const jobPassLabel = showJobPassBadge
                  ? (String(job?.yolo?.pass?.altLabel || '') || getMusicVideoPassDisplayName(jobPassType))
                  : ''
                const statusLabel = job.status === 'queued' ? 'Queued'
                  : job.status === 'paused' ? 'Paused'
                  : job.status === 'uploading' ? 'Uploading input'
                  : job.status === 'configuring' ? 'Configuring workflow'
                  : job.status === 'queuing' ? (awaitingSpendApproval ? APPROVAL_WAIT_LABEL : 'Queued in ComfyUI')
                  : job.status === 'running' ? 'Generating'
                  : job.status === 'saving' ? 'Saving to project'
                  : job.status === 'done' ? 'Complete'
                  : job.status === 'error' ? 'Failed'
                  : job.status
                const isStaleOutputError = typeof job.error === 'string'
                  && /stale\/duplicate output|stale output|duplicate output/i.test(job.error)
                const title = `${job.workflowLabel || job.workflowId}${job.prompt ? ` — ${job.prompt}` : ''}`
                const canCreateAngleSheet = (
                  job.status === 'done'
                  && (job.workflowId === 'multi-angles' || job.workflowId === 'multi-angles-scene')
                  && Array.isArray(job.resultAssetIds)
                  && job.resultAssetIds.length > 1
                )
                return (
                  <div key={job.id} className="bg-sf-dark-800 rounded-lg p-3 border border-sf-dark-700">
                    <div className="flex items-center justify-between text-[10px] text-sf-text-muted mb-1">
                      <span className="text-sf-text-primary truncate" title={title}>
                        {job.workflowLabel || job.workflowId}
                      </span>
                      <span className="tabular-nums">{percent}%</span>
                    </div>
                    <div className="h-1.5 bg-sf-dark-900 rounded-full overflow-hidden">
                      <div className="h-full bg-sf-accent transition-all duration-300" style={{ width: `${percent}%` }} />
                    </div>
                    <div className="mt-1 text-[9px] text-sf-text-muted flex items-center gap-1.5 flex-wrap">
                      <span>{statusLabel}{job.node ? ` · Node ${job.node}` : ''}</span>
                      {showJobPassBadge && (
                        <span
                          className="px-1 py-0.5 rounded border border-sf-dark-600 bg-sf-dark-900 text-[8.5px] tracking-wider uppercase text-sf-text-secondary"
                          title={`Pass: ${jobPassLabel}`}
                        >
                          {jobPassBadge}
                        </span>
                      )}
                    </div>
                    {hasReferenceAnchors && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        <span
                          className="px-1.5 py-0.5 rounded border border-sf-accent/30 bg-sf-accent/15 text-[9px] text-sf-accent"
                          title={referenceNameParts.join(' + ')}
                        >
                          {`Anchors: ${referenceRoleLabel}${referenceNameParts.length > 0 ? ` (${referenceNameParts.join(' + ')})` : ''}`}
                        </span>
                        {consistencyLabel && (
                          <span className="px-1.5 py-0.5 rounded border border-sf-dark-600 bg-sf-dark-700 text-[9px] text-sf-text-secondary">
                            Consistency: {consistencyLabel}
                          </span>
                        )}
                      </div>
                    )}
                    {job.error && (
                      <div className="mt-1 space-y-1">
                        {isStaleOutputError && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-yellow-500/30 bg-yellow-500/15 text-[9px] text-yellow-300">
                            Stale output detected
                          </span>
                        )}
                        <div className="text-[9px] text-sf-error">{job.error}</div>
                      </div>
                    )}
                    {(canCreateAngleSheet || job.status === 'error') && (
                      <div className="mt-2 flex items-center gap-2">
                        {canCreateAngleSheet && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCreateAngleSheetForJob(job)}
                              disabled={Boolean(job.isCombiningAngles)}
                              className="px-2 py-1 rounded border border-sf-dark-600 bg-sf-dark-700 hover:bg-sf-dark-600 text-[10px] text-sf-text-primary disabled:opacity-60"
                            >
                              {job.isCombiningAngles ? 'Creating Sheet...' : 'Create Angle Sheet'}
                            </button>
                            {job.combineError && (
                              <span className="text-[9px] text-sf-error">{job.combineError}</span>
                            )}
                          </>
                        )}
                        {job.status === 'error' && (
                          <button
                            type="button"
                            onClick={() => handleRequeueFailedJob(job)}
                            className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded border border-sf-dark-600 bg-sf-dark-700 text-sf-text-muted transition-colors hover:border-sf-accent/50 hover:bg-sf-dark-600 hover:text-sf-text-primary"
                            title="Retry this failed job"
                            aria-label="Retry failed job"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* Info panel (collapsible) */}
          <div className="p-4">
            <button
              type="button"
              onClick={() => setWorkflowInfoExpanded(prev => !prev)}
              className="w-full flex items-center justify-between gap-2 text-left text-[10px] text-sf-text-muted uppercase tracking-wider mb-2 hover:text-sf-text-primary transition-colors"
            >
              {t('generate.info.title')}
              {workflowInfoExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
            {workflowInfoExpanded && (
            <div className="space-y-2 text-[11px] text-sf-text-secondary">
              {generationMode === 'single' ? (
                <>
                  <div><span className="text-sf-text-muted">{t('generate.info.category')}:</span> {category}</div>
                  <div><span className="text-sf-text-muted">{t('generate.info.workflow')}:</span> {currentWorkflow?.label}</div>
                  <div><span className="text-sf-text-muted">{t('generate.info.hardware')}:</span> {currentWorkflowTierMeta?.label || t('generate.info.unknown')}</div>
                  <div><span className="text-sf-text-muted">{t('generate.info.runtime')}:</span> {currentWorkflowRuntimeLabel}</div>
                  {currentWorkflowUsesCloud && (
                    <div>
                      <span className="text-sf-text-muted">{t('generate.info.cloudEstimate')}:</span>{' '}
                      {dependencyCheck.status === 'checking'
                        ? 'Checking pricing...'
                        : dependencyCheck?.estimatedCredits
                          ? (
                            <>
                              {formatCreditsRange(dependencyCheck.estimatedCredits, 1)} ({formatUsdRangeFromCredits(dependencyCheck.estimatedCredits, 1)})
                              {dependencyCheck?.hasPriceMetadata && (
                                <span className="text-yellow-400"> (dynamic pricing)</span>
                              )}
                            </>
                          )
                          : (
                            dependencyCheck?.hasPriceMetadata
                              ? 'Dynamic pricing (estimate unavailable)'
                              : 'No credit metadata'
                          )}
                    </div>
                  )}
                  <div><span className="text-sf-text-muted">{t('generate.info.needsInput')}:</span> {currentWorkflow?.needsImage ? t('generate.info.yesImage') : t('generate.info.no')}</div>
                  {category === 'video' && (
                    <>
                      <div><span className="text-sf-text-muted">{t('generate.info.output')}:</span> {duration}s @ {fps}fps ({getFrameCount()} frames)</div>
                      <div><span className="text-sf-text-muted">{t('generate.info.resolution')}:</span> {resolution.width}x{resolution.height}</div>
                    </>
                  )}
                  {category === 'image' && currentOutputResolution && (imageResolutionControlVisible || seedreamUsesInputResolution) && (
                    <div><span className="text-sf-text-muted">Output size:</span> {currentOutputResolution.width}x{currentOutputResolution.height}</div>
                  )}
                  {category === 'audio' && (
                    <>
                      <div><span className="text-sf-text-muted">{workflowId === 'music-gen-yue2' ? 'Song length:' : 'Duration:'}</span> {workflowId === 'music-gen-yue2'
                        ? (selectedMusicLength.lengthMode === 'automatic' ? `Automatic (${selectedMusicLength.durationSeconds / 60}-minute safety limit)` : `Custom maximum ${selectedMusicLength.durationSeconds}s (may end earlier)`)
                        : `${musicDuration}s`}</div>
                      {workflowId !== 'music-gen-yue2' && <>
                        <div><span className="text-sf-text-muted">BPM:</span> {bpm}</div>
                        <div><span className="text-sf-text-muted">Key:</span> {keyscale}</div>
                      </>}
                    </>
                  )}
                  <div><span className="text-sf-text-muted">{t('generate.info.seed')}:</span> {seed}</div>
                </>
              ) : (
                <>
                  <div><span className="text-sf-text-muted">Mode:</span> {DIRECTOR_MODE_BETA_LABEL}</div>
                  <div><span className="text-sf-text-muted">Creation:</span> {yoloModeLabel}</div>
                  {!isYoloMusicMode && (
                    <>
                      <div>
                        <span className="text-sf-text-muted">Keyframe source:</span> {yoloStoryboardProfileRuntimeMeta?.label || yoloStoryboardProfileRuntime}
                      </div>
                      {yoloStoryboardUsesCloudTier ? (
                        <div>
                          <span className="text-sf-text-muted">Keyframe cloud tier:</span> {yoloSelectedStoryboardTierMeta?.label || yoloNormalizedAdStoryboardTier}
                        </div>
                      ) : (
                        <div>
                          <span className="text-sf-text-muted">Keyframe local workflow:</span> {yoloSelectedAdStageRouting?.imageLabel || getWorkflowDisplayLabel(yoloStoryboardWorkflowId)}
                        </div>
                      )}
                      <div>
                        <span className="text-sf-text-muted">Video source:</span> {yoloVideoProfileRuntimeMeta?.label || yoloVideoProfileRuntime}
                      </div>
                      {yoloVideoUsesCloudTier ? (
                        <div>
                          <span className="text-sf-text-muted">Video cloud tier:</span> {yoloSelectedVideoTierMeta?.label || yoloNormalizedAdVideoTier}
                        </div>
                      ) : (
                        <div>
                          <span className="text-sf-text-muted">Video local workflow:</span> {yoloSelectedAdStageRouting?.videoLabel || getWorkflowDisplayLabel(yoloDefaultVideoWorkflowId)}
                        </div>
                      )}
                      <div>
                        <span className="text-sf-text-muted">Requested video FPS:</span> {yoloVideoFps}
                        {!yoloSelectedVideoWorkflowSupportsCustomFps ? ' (provider-dependent)' : ''}
                      </div>
                    </>
                  )}
                  {isYoloMusicMode && (
                    <div><span className="text-sf-text-muted">Profile:</span> {yoloMusicQualityProfile}</div>
                  )}
                  <div><span className="text-sf-text-muted">Keyframe workflow:</span> {yoloStoryboardWorkflowId}</div>
                  <div><span className="text-sf-text-muted">Keyframe runtime:</span> {formatWorkflowHardwareRuntime(yoloStoryboardWorkflowId)}</div>
                  <div><span className="text-sf-text-muted">Video default:</span> {getWorkflowDisplayLabel(yoloDefaultVideoWorkflowId)}</div>
                  <div><span className="text-sf-text-muted">Video runtime:</span> {formatWorkflowHardwareRuntime(yoloDefaultVideoWorkflowId)}</div>
                  <div><span className="text-sf-text-muted">Video queue target:</span> {yoloSelectedVideoWorkflowLabel}</div>
                  <div><span className="text-sf-text-muted">Video target tier:</span> {yoloVideoTargetTierSummary}</div>
                  <div><span className="text-sf-text-muted">Scenes:</span> {yoloSceneCount}</div>
                  <div><span className="text-sf-text-muted">Planned variants:</span> {yoloVariants.length}</div>
                  <div><span className="text-sf-text-muted">Queue variants:</span> {yoloQueueVariants.length}</div>
                  <div><span className="text-sf-text-muted">Keyframes ready:</span> {yoloStoryboardReadyCount}/{yoloQueueVariants.length}</div>
                </>
              )}
            </div>
            )}
          </div>
          </div>
          </>
          )}
        </div>
      </div>

      {/* ComfyUI activity log – always present, expand/collapse for troubleshooting */}
      <div className="flex-shrink-0 border-t border-sf-dark-700 bg-sf-dark-900">
        <button
          type="button"
          onClick={() => setComfyLogExpanded(prev => !prev)}
          className="w-full h-9 flex items-center justify-between gap-2 px-3 text-left text-[11px] text-sf-text-muted hover:bg-sf-dark-800 hover:text-sf-text-primary transition-colors"
          title={comfyLogExpanded ? 'Collapse ComfyUI log' : 'Show ComfyUI activity log'}
        >
          <span className="flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5" />
            ComfyUI log
            {comfyLogLines.length > 0 && (
              <span className="text-[9px] opacity-70">{comfyLogLines.length} lines</span>
            )}
          </span>
          {comfyLogExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
        {comfyLogExpanded && (
          <div className="h-44 overflow-y-auto border-t border-sf-dark-700 bg-black/40 font-mono text-[10px] text-sf-text-secondary">
            {comfyLogLines.length === 0 ? (
              <div className="p-3 text-sf-text-muted">No activity yet. Queue a generation to see ComfyUI events here.</div>
            ) : (
              <div className="p-2 space-y-0.5">
                {comfyLogLines.map((line, i) => (
                  <div key={i} className={`flex gap-2 ${line.type === 'error' ? 'text-sf-error' : ''}`}>
                    <span className="text-sf-text-muted flex-shrink-0">[{line.ts}]</span>
                    <span className="break-all">{line.msg}</span>
                  </div>
                ))}
                <div ref={comfyLogEndRef} />
              </div>
            )}
          </div>
        )}
      </div>

      <ImageAnnotationModal
        isOpen={annotationModalOpen}
        onClose={closeAnnotationModal}
        initialImageUrl={annotationInitialUrl}
        otherImageAssets={assets.filter(a => a.type === 'image')}
        onUseAsRef={handleAnnotationUseAsRef}
      />
      <ConfirmDialog
        isOpen={Boolean(confirmDialog)}
        title={confirmDialog?.title || 'Confirm action'}
        message={confirmDialog?.message || ''}
        confirmLabel={confirmDialog?.confirmLabel || 'Confirm'}
        cancelLabel={confirmDialog?.cancelLabel || 'Cancel'}
        tone={confirmDialog?.tone || 'danger'}
        onConfirm={() => resolveConfirmDialog(true)}
        onCancel={() => resolveConfirmDialog(false)}
      />
      <ApiKeyDialog
        open={apiKeyDialogOpen}
        onClose={() => setApiKeyDialogOpen(false)}
      />
    </div>
  )
}

export default GenerateWorkspace
