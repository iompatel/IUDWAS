import React, { useState, useEffect, useRef } from 'react';
import { api, downloadWithAuth } from '../services/api';
import { useToast } from '../context/ToastContext';
import { DocumentItem } from '../types';
import { AppleCard } from '../components/ui/AppleCard';
import { AppleButton } from '../components/ui/AppleButton';
import { AppleInput } from '../components/ui/AppleInput';
import { AppleSelect } from '../components/ui/AppleSelect';
import { AppleBadge } from '../components/ui/AppleBadge';
import { AppleSegmentedControl } from '../components/ui/AppleSegmentedControl';
import { PageHeader, SectionHeader } from '../components/ui/PageHeader';
import { LoadingSpinner, EmptyState } from '../components/ui/LoadingSpinner';
import {
  Bot,
  Sparkles,
  Search,
  FileText,
  Send,
  User,
  Zap,
  BookOpen,
  ArrowRight,
  ShieldCheck,
  Check,
  Download,
} from 'lucide-react';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  suggested_actions?: string[];
}

/**
 * Renders the assistant's lightweight markup: **bold** spans and newlines,
 * as real React nodes (no dangerouslySetInnerHTML — content is escaped by React).
 */
const renderInline = (text: string): React.ReactNode[] => {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-bold">{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
};

const RichText: React.FC<{ content: string }> = ({ content }) => (
  <>
    {content.split('\n').map((line, i) => (
      <p key={i} className={i > 0 ? 'mt-1.5' : undefined}>
        {renderInline(line)}
      </p>
    ))}
  </>
);

export const AIAssistantPage: React.FC = () => {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'chat' | 'summarizer' | 'semantic_search'>('chat');

  // Authenticated download for semantic search results
  const [downloadingSearchDocId, setDownloadingSearchDocId] = useState<string | null>(null);
  const handleSearchResultDownload = async (documentId: string, filename: string) => {
    if (downloadingSearchDocId) return;
    setDownloadingSearchDocId(documentId);
    try {
      await downloadWithAuth(`/documents/${documentId}/download`, `${filename}.pdf`);
      showToast('success', 'Download Started', filename);
    } catch (err: any) {
      showToast('error', 'Download Failed', err.message);
    } finally {
      setDownloadingSearchDocId(null);
    }
  };

  // Chat State
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Hello! 👋 I am your IUDWAS assistant. Ask me anything — every answer I give is grounded in the live university database: the real approval chains, the real SLAs, your actual documents and your real request statuses.\n\nTry one of the buttons below, or just type your question.',
      timestamp: new Date().toISOString(),
      suggested_actions: [
        'What is the status of my documents?',
        'Where is my transcript?',
        'What can each role do here?',
      ],
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [selectedDocContext, setSelectedDocContext] = useState('');
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Summarizer State
  const [summarizeText, setSummarizeText] = useState('');
  const [summarizeDocId, setSummarizeDocId] = useState('');
  const [summaryResult, setSummaryResult] = useState<any>(null);
  const [summarizing, setSummarizing] = useState(false);

  // Semantic Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    api.documents.list({ limit: 50 }).then((res) => setDocuments(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (customPrompt?: string) => {
    const text = customPrompt || chatInput;
    if (!text.trim()) return;

    const userMsg: ChatMessage = {
      role: 'user',
      content: text.trim(),
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) setChatInput('');
    setChatLoading(true);

    try {
      const res = await api.ai.chat({
        message: text.trim(),
        document_context_id: selectedDocContext || undefined,
      });

      const assistantMsg: ChatMessage = {
        role: 'assistant',
        content: res.data.reply,
        timestamp: res.data.timestamp,
        suggested_actions: res.data.suggested_actions,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      showToast('error', 'AI Assistant Error', err.message);
    } finally {
      setChatLoading(false);
    }
  };

  const handleSummarize = async () => {
    if (!summarizeText && !summarizeDocId) {
      showToast('warning', 'Input Required', 'Please enter text or select a document to summarize');
      return;
    }

    setSummarizing(true);
    try {
      const res = await api.ai.summarize({
        text: summarizeText || undefined,
        document_id: summarizeDocId || undefined,
      });
      setSummaryResult(res.data);
      showToast('success', 'Summary Generated', 'Summary created.');
    } catch (err: any) {
      showToast('error', 'Summarizer Error', err.message);
    } finally {
      setSummarizing(false);
    }
  };

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearching(true);
    try {
      const res = await api.ai.search(searchQuery.trim());
      setSearchResults(res.data || []);
    } catch (err: any) {
      showToast('error', 'Search Error', err.message);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6 animate-apple-fade-in">
      <PageHeader
        eyebrow="Document intelligence"
        title="Assistant & OCR"
        description="Ask questions about accessible documents, summarize extracted text, and search indexed contents."
      />

      <div className="no-scrollbar overflow-x-auto pb-1">
        <AppleSegmentedControl
          options={[
            { value: 'chat', label: 'Assistant' },
            { value: 'summarizer', label: 'Summarizer' },
            { value: 'semantic_search', label: 'Document search' },
          ]}
          value={activeTab}
          onChange={(v) => setActiveTab(v as any)}
        />
      </div>

      {/* Tab 1: AI Chatbot */}
      {activeTab === 'chat' && (
        <div className="grid min-h-[620px] grid-cols-1 gap-6 lg:h-[calc(100vh-18rem)] lg:grid-cols-12">
          {/* Main Chat Area */}
          <AppleCard className="lg:col-span-8 flex flex-col justify-between p-0 overflow-hidden h-full">
            {/* Context Selector Header */}
            <div className="flex items-center justify-between gap-4 border-b border-[color:var(--separator)] bg-[color:var(--fill)] p-3.5">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-apple-purple/10 text-apple-purple dark:bg-apple-purple/20 dark:text-[#D0A0FF]">
                  <Bot className="h-[18px] w-[18px]" />
                </div>
                <div>
                  <h4 className="text-[12px] font-semibold text-[color:var(--label-primary)]">
                    IUDWAS assistant
                  </h4>
                  <p className="text-[10px] text-[color:var(--label-tertiary)]">Answers use documents you can access</p>
                </div>
              </div>

              <div className="max-w-xs">
                <select
                  value={selectedDocContext}
                  onChange={(e) => setSelectedDocContext(e.target.value)}
                  className="max-w-[180px] rounded-lg border border-transparent bg-[color:var(--fill-strong)] px-2.5 py-1.5 text-[11px] text-[color:var(--label-primary)] focus:border-apple-blue/40 focus:outline-none focus:ring-4 focus:ring-apple-blue/15 sm:max-w-xs"
                >
                  <option value="">Ground on All Documents</option>
                  {documents.map((d) => (
                    <option key={d.document_id} value={d.document_id}>
                      Doc Context: {d.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Chat Messages Log */}
            <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-3 ${
                    msg.role === 'user' ? 'flex-row-reverse' : ''
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                      msg.role === 'user'
                        ? 'bg-apple-blue text-white'
                        : 'bg-apple-purple/10 text-apple-purple dark:bg-apple-purple/20 dark:text-[#D0A0FF]'
                    }`}
                  >
                    {msg.role === 'user' ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
                  </div>

                  <div
                    className={`max-w-[80%] rounded-2xl p-4 text-xs sm:text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-apple-blue text-white rounded-tr-none'
                        : 'border border-[color:var(--separator)] bg-[color:var(--fill)] text-[color:var(--label-primary)] rounded-tl-none whitespace-pre-wrap'
                    }`}
                  >
                    <RichText content={msg.content} />

                    {/* Suggested follow-up prompts */}
                    {msg.suggested_actions && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[color:var(--separator)] pt-2.5">
                        {msg.suggested_actions.map((act, aIdx) => (
                          <AppleButton
                            key={aIdx}
                            variant="ghost"
                            size="sm"
                            className="px-2.5 py-1 text-[11px] font-medium rounded-full"
                            onClick={() => handleSendMessage(act)}
                          >
                            {act}
                          </AppleButton>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {chatLoading && (
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-apple-purple text-white flex items-center justify-center">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div className="flex items-center gap-2 rounded-2xl border border-[color:var(--separator)] bg-[color:var(--fill)] p-3 text-[12px] text-[color:var(--label-secondary)]">
                    <span className="w-2 h-2 rounded-full bg-apple-purple animate-ping" />
                    <span>Analyzing university documents and policies...</span>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input Bar */}
            <div className="border-t border-[color:var(--separator)] bg-[color:var(--fill)] p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask a question about documents, policies, or OCR..."
                  className="min-h-[42px] flex-1 rounded-xl border border-transparent bg-[color:var(--panel)] px-3.5 py-2.5 text-body text-[color:var(--label-primary)] placeholder:text-[color:var(--label-tertiary)] focus:border-apple-blue/40 focus:outline-none focus:ring-4 focus:ring-apple-blue/15"
                />
                <AppleButton
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={!chatInput.trim() || chatLoading}
                  icon={<Send className="w-5 h-5" />}
                >
                  Send
                </AppleButton>
              </form>
            </div>
          </AppleCard>

          {/* Right 4 Columns: Guidelines & Capabilities */}
          <div className="lg:col-span-4 space-y-4">
            <AppleCard className="space-y-3 p-5">
              <h3 className="flex items-center gap-2 text-[13px] font-semibold text-[color:var(--label-primary)]">
                <BookOpen className="w-5 h-5 text-apple-blue" />
                Assistant Capabilities
              </h3>
              <ul className="space-y-2 text-[11px] leading-relaxed text-[color:var(--label-secondary)]">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-apple-green flex-shrink-0 mt-0.5" />
                  <span><strong>Grounded in University DB:</strong> Answers questions using uploaded transcripts, research grants, and syllabus files.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-apple-green flex-shrink-0 mt-0.5" />
                  <span><strong>SLA & Policy Guidance:</strong> Provides turnaround SLAs and prerequisite rules.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-apple-green flex-shrink-0 mt-0.5" />
                  <span><strong>Role-Aware Responses:</strong> Customizes actions for Students, Faculty, and Administrators.</span>
                </li>
              </ul>
            </AppleCard>

            <AppleCard className="p-5 space-y-2">
              <h4 className="eyebrow text-[color:var(--label-tertiary)]">
                Suggested Prompts
              </h4>
              <div className="space-y-1.5">
                {[
                  'Where is my transcript?',
                  'Explain the Medical Leave approval chain',
                  'What is the status of my requests?',
                  'How does OCR text extraction work here?',
                ].map((prompt, pIdx) => (
                  <AppleButton
                    key={pIdx}
                    variant="ghost"
                    size="sm"
                    className="w-full text-left"
                    onClick={() => handleSendMessage(prompt)}
                  >
                    <span className="flex items-center justify-between w-full">
                      <span className="truncate">{prompt}</span>
                      <ArrowRight className="w-4 h-4 text-neutral-400 flex-shrink-0" />
                    </span>
                  </AppleButton>
                ))}
              </div>
            </AppleCard>
          </div>
        </div>
      )}

      {/* Tab 2: Document Auto Summarizer */}
      {activeTab === 'summarizer' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <AppleCard className="space-y-4 p-6">
            <h3 className="flex items-center gap-2 text-headline text-[color:var(--label-primary)]">
              <Zap className="w-5 h-5 text-apple-orange" />
              Generate Executive Summary
            </h3>
            <p className="text-[12px] leading-relaxed text-[color:var(--label-secondary)]">
              Select an uploaded document or paste custom text to generate structured key points and reading time metrics.
            </p>

            <AppleSelect
              label="Select Document from Vault"
              value={summarizeDocId}
              onChange={(e) => setSummarizeDocId(e.target.value)}
            >
              <option value="">Or choose existing document...</option>
              {documents.map((d) => (
                <option key={d.document_id} value={d.document_id}>
                  {d.title} (v{d.version})
                </option>
              ))}
            </AppleSelect>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[color:var(--label-secondary)]">
                Or Paste Document Content
              </label>
              <textarea
                rows={6}
                value={summarizeText}
                onChange={(e) => setSummarizeText(e.target.value)}
                placeholder="Paste university text, research abstracts, or transcript syllabus here..."
                className="w-full rounded-xl border border-transparent bg-[color:var(--fill)] p-3.5 text-[12px] text-[color:var(--label-primary)] placeholder:text-[color:var(--label-tertiary)] focus:border-apple-blue/40 focus:bg-[color:var(--panel)] focus:outline-none focus:ring-4 focus:ring-apple-blue/15"
              />
            </div>

            <AppleButton
              variant="primary"
              size="md"
              className="w-full"
              loading={summarizing}
              onClick={handleSummarize}
            >
              Run AI Summarization
            </AppleButton>
          </AppleCard>

          {/* Summary Output */}
            <AppleCard className="flex flex-col justify-between space-y-4 p-6">
            <div>
              <div className="flex items-center justify-between border-b border-[color:var(--separator)] pb-3">
                <h3 className="text-headline text-[color:var(--label-primary)]">Executive briefing</h3>
                {summaryResult && !!summaryResult.summary && (
                  <AppleBadge variant="green" size="sm">
                    {summaryResult.reading_time_seconds}s Reading Time
                  </AppleBadge>
                )}
              </div>

              {summaryResult && !(summaryResult.summary_status === 'unavailable' || !summaryResult.summary) ? (
                <div className="mt-4 space-y-4">
                  <div className="whitespace-pre-wrap rounded-xl border border-[color:var(--separator)] bg-[color:var(--fill)] p-4 text-[12px] leading-relaxed text-[color:var(--label-primary)] sm:text-body">
                    {summaryResult.summary}
                  </div>

                  {summaryResult.key_points && summaryResult.key_points.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="eyebrow text-[color:var(--label-tertiary)]">
                        Key points
                      </h4>
                      <ul className="space-y-1.5 text-[12px] text-[color:var(--label-secondary)]">
                        {summaryResult.key_points.map((pt: string, idx: number) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-apple-blue mt-1.5 flex-shrink-0" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : summaryResult && !summaryResult.summary ? (
                <div className="mt-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
                  {summaryResult.message || 'No OCR text is available to summarize yet.'}
                </div>
              ) : (
                <div className="py-20 text-center text-[12px] text-[color:var(--label-tertiary)]">
                  Select a document on the left and click Run AI Summarization to view results.
                </div>
              )}
            </div>
          </AppleCard>
        </div>
      )}

      {/* Tab 3: Semantic Search */}
      {activeTab === 'semantic_search' && (
        <div className="space-y-4">
          <AppleCard className="p-6">
            <form onSubmit={handleSemanticSearch} className="flex items-center gap-3">
              <AppleInput
                placeholder="Search across all document text, transcripts, and proposals..."
                icon={<Search className="w-5 h-5" />}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <AppleButton type="submit" variant="primary" loading={searching}>
                Search
              </AppleButton>
            </form>
          </AppleCard>

          {searching ? (
            <LoadingSpinner message="Searching indexed document text..." />
          ) : searchResults.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {searchResults.map((item) => (
                <AppleCard key={item.document_id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="text-[13px] font-semibold text-[color:var(--label-primary)]">
                        {item.title}
                      </h4>
                      <p className="mt-0.5 text-[11px] text-[color:var(--label-tertiary)]">{item.category_name || 'Academic record'} · {item.department_name}</p>
                    </div>
                    <AppleBadge variant="teal" size="sm">
                      {(item.relevance_score * 100).toFixed(0)}% Match
                    </AppleBadge>
                  </div>

                  <div className="rounded-xl bg-[color:var(--fill)] p-3 font-mono text-[11px] leading-relaxed text-[color:var(--label-secondary)]">
                    {item.snippet}
                  </div>

                  <div className="pt-2 flex justify-end">
                    <AppleButton
                      variant="secondary"
                      size="sm"
                      icon={<Download className="w-4 h-4" />}
                      loading={downloadingSearchDocId === item.document_id}
                      onClick={() => handleSearchResultDownload(item.document_id, item.title || 'document')}
                    >
                      Download Document
                    </AppleButton>
                  </div>
                </AppleCard>
              ))}
            </div>
          ) : searchQuery ? (
            <AppleCard>
              <EmptyState title="No matching content" description="Try broadening your search keywords." />
            </AppleCard>
          ) : null}
        </div>
      )}
    </div>
  );
};
