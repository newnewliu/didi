'use client';

import { useState, useRef, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface UploadResult {
  success: boolean;
  imported: number;
  failed: number;
  total: number;
  fileName?: string;
  error?: string;
  timestamp: string;
}

export default function IngestPage() {
  const [secret, setSecret] = useState('');
  const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState<UploadResult[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = useCallback(async (file: File) => {
    if (!secret) {
      alert('请输入管理密钥');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('secret', secret);

      const res = await fetch('/api/feedback/upload', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();

      setResults(prev => [{
        success: json.success || false,
        imported: json.imported || 0,
        failed: json.failed || 0,
        total: json.total || 0,
        fileName: file.name,
        error: json.error,
        timestamp: new Date().toLocaleString('zh-CN'),
      }, ...prev]);
    } catch (err) {
      setResults(prev => [{
        success: false,
        imported: 0,
        failed: 0,
        total: 0,
        fileName: file.name,
        error: err instanceof Error ? err.message : '上传失败',
        timestamp: new Date().toLocaleString('zh-CN'),
      }, ...prev]);
    } finally {
      setUploading(false);
    }
  }, [secret]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleUpload(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file && file.name.endsWith('.json')) {
      handleUpload(file);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-3xl font-bold tracking-tight">数据导入</h1>

      <div className="grid gap-6 md:grid-cols-2">
        {/* File Upload */}
        <Card>
          <CardHeader>
            <CardTitle>文件上传</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">管理密钥</label>
              <Input
                type="password"
                placeholder="输入 ADMIN_SECRET..."
                value={secret}
                onChange={e => setSecret(e.target.value)}
              />
            </div>

            <div
              className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer ${
                dragOver ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-gray-400'
              }`}
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleFileSelect}
              />
              <div className="space-y-2">
                <p className="text-lg font-medium text-muted-foreground">
                  {uploading ? '上传中...' : '拖拽 JSON 文件到此处'}
                </p>
                <p className="text-sm text-muted-foreground">
                  或点击选择文件
                </p>
                <p className="text-xs text-muted-foreground">
                  支持 $D-N 日期占位符自动替换
                </p>
              </div>
            </div>

            {uploading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                正在导入并自动进行 AI 分类...
              </div>
            )}
          </CardContent>
        </Card>

        {/* API Documentation */}
        <Card>
          <CardHeader>
            <CardTitle>API 接入</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm font-medium mb-2">接口地址</p>
              <code className="block bg-muted p-2 rounded text-sm">
                POST /api/feedback/ingest
              </code>
            </div>

            <div>
              <p className="text-sm font-medium mb-2">请求头</p>
              <code className="block bg-muted p-2 rounded text-sm whitespace-pre">{`X-Admin-Secret: <your-secret>
Content-Type: application/json`}</code>
            </div>

            <div>
              <p className="text-sm font-medium mb-2">请求体示例</p>
              <pre className="bg-muted p-3 rounded text-xs overflow-auto max-h-48">{`[
  {
    "passengerId": "P1001",
    "tripId": "T20260419001",
    "vehicleId": "V101",
    "city": "北京",
    "route": "望京-三里屯",
    "pickupLocation": "望京SOHO",
    "dropoffLocation": "三里屯太古里",
    "tripStartAt": "2026-04-19T10:30:00",
    "tripDuration": 25,
    "tripDistance": 8.5,
    "waitingTime": 3,
    "rating": 4,
    "content": "整体体验不错",
    "weather": "晴"
  }
]`}</pre>
            </div>

            <div>
              <p className="text-sm font-medium mb-2">curl 示例</p>
              <pre className="bg-muted p-3 rounded text-xs overflow-auto">{`curl -X POST \\
  https://your-domain/api/feedback/ingest \\
  -H "X-Admin-Secret: your-secret" \\
  -H "Content-Type: application/json" \\
  -d '[{"passengerId":"P1001",...}]'`}</pre>
            </div>

            <p className="text-xs text-muted-foreground">
              数据导入后会自动触发 AI 分类（GLM-4-Plus + 规则引擎三级降级）
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Import History */}
      {results.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>导入记录</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {results.map((r, i) => (
                <div
                  key={i}
                  className={`flex items-center justify-between rounded-lg border p-3 ${
                    r.success ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'
                  }`}
                >
                  <div className="space-y-1">
                    <p className="text-sm font-medium">
                      {r.fileName || 'API 导入'}
                    </p>
                    <p className="text-xs text-muted-foreground">{r.timestamp}</p>
                  </div>
                  <div className="text-right">
                    {r.success ? (
                      <p className="text-sm">
                        <span className="text-green-600 font-medium">{r.imported} 条成功</span>
                        {r.failed > 0 && (
                          <span className="text-red-600 ml-2">{r.failed} 条失败</span>
                        )}
                      </p>
                    ) : (
                      <p className="text-sm text-red-600">{r.error || '导入失败'}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
