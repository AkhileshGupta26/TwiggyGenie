import { useState } from 'react';
import { X, Copy, Check, Plug, Shield } from 'lucide-react';

interface McpConnectModalProps {
  token: string;
  onClose: () => void;
}

export function McpConnectModal({ token, onClose }: McpConnectModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const mcpUrl = `${window.location.origin}/mcp`;

  const copy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const clientConfig = JSON.stringify(
    {
      mcpServers: {
        'twiggy-genie': {
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2
  );

  const curlCmd = `curl -X POST ${window.location.origin}/api/eval/token \\
  -H "Content-Type: application/json" \\
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'`;

  const tools = [
    'search_restaurants',
    'get_menu',
    'add_to_cart',
    'view_cart',
    'preview_order',
    'place_order',
    'track_order',
    'cancel_order',
  ];

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-stone-900 text-orange-400 flex items-center justify-center">
              <Plug className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-stone-900 text-sm">Connect Any MCP Assistant</h3>
              <p className="text-[11px] text-stone-500">Remote Streamable HTTP · Per-user Bearer Auth</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-stone-700">MCP Server Endpoint</label>
              <button
                onClick={() => copy('url', mcpUrl)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 hover:text-orange-700 cursor-pointer"
              >
                {copiedKey === 'url' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedKey === 'url' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="font-mono text-xs bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-stone-800 break-all">
              {mcpUrl}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-stone-700">Your Bearer Token</label>
              <button
                onClick={() => copy('tok', token)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 hover:text-orange-700 cursor-pointer"
              >
                {copiedKey === 'tok' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedKey === 'tok' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="font-mono text-xs bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-stone-700 truncate">
              {token}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-stone-700">Cursor / Claude / MCP Inspector JSON</label>
              <button
                onClick={() => copy('cfg', clientConfig)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 hover:text-orange-700 cursor-pointer"
              >
                {copiedKey === 'cfg' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedKey === 'cfg' ? 'Copied' : 'Copy JSON'}
              </button>
            </div>
            <pre className="font-mono text-[11px] bg-stone-950 text-emerald-300 rounded-xl p-3.5 overflow-x-auto leading-relaxed">
              {clientConfig}
            </pre>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-stone-700">Create Fresh Eval Test Token</label>
              <button
                onClick={() => copy('curl', curlCmd)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 hover:text-orange-700 cursor-pointer"
              >
                {copiedKey === 'curl' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedKey === 'curl' ? 'Copied' : 'Copy curl'}
              </button>
            </div>
            <pre className="font-mono text-[11px] bg-stone-100 text-stone-800 rounded-xl p-3 overflow-x-auto leading-relaxed">
              {curlCmd}
            </pre>
          </div>

          <div>
            <div className="text-xs font-semibold text-stone-700 mb-2 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-emerald-600" />
              Exposed MCP Tools (all 8 enforce guardrails in code)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {tools.map((t) => (
                <span key={t} className="font-mono text-[11px] px-2 py-1 rounded-lg bg-orange-50 text-orange-800 border border-orange-200/70">
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
