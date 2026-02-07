import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, X, Zap, AlertTriangle, Info, CheckCircle, ChevronRight, ScanLine, RefreshCw, Shield, Pill, Volume2, Plus, ArrowLeft, Activity, Upload, FileText, Image as ImageIcon, Cloud, CloudOff } from 'lucide-react';
import { scanDocument, quickScanMedicine } from '../services/scannerService';
import { ScannedDocument, getScannedDocuments } from '../services/cloudDocumentStore';

const ScanScreen: React.FC = () => {
    const [step, setStep] = useState<'camera' | 'scanning' | 'result' | 'history'>('camera');
    const [flash, setFlash] = useState(false);
    const [scanLinePos, setScanLinePos] = useState(0);
    const [scannedResult, setScannedResult] = useState<ScannedDocument | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [cameraActive, setCameraActive] = useState(false);
    const [cameraReady, setCameraReady] = useState(false);
    
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Start camera
    const startCamera = useCallback(async () => {
        try {
            setCameraReady(false);
            setError(null);
            
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { 
                    facingMode: 'environment', // Use back camera
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                }
            });
            
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                streamRef.current = stream;
                setCameraActive(true);
                
                // Wait for video to be ready
                videoRef.current.onloadedmetadata = () => {
                    videoRef.current?.play()
                        .then(() => {
                            setCameraReady(true);
                        })
                        .catch((playError) => {
                            console.error('Video play error:', playError);
                            setError('Could not start camera preview.');
                        });
                };
            }
        } catch (err: any) {
            console.error('Camera error:', err);
            if (err.name === 'NotAllowedError') {
                setError('Camera permission denied. Please allow camera access or upload an image.');
            } else if (err.name === 'NotFoundError') {
                setError('No camera found. Please upload an image instead.');
            } else {
                setError('Could not access camera. Please upload an image.');
            }
            setCameraActive(false);
        }
    }, []);

    // Stop camera
    const stopCamera = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setCameraActive(false);
        setCameraReady(false);
    }, []);

    useEffect(() => {
        if (step === 'camera') {
            // Small delay to ensure DOM is ready
            const timer = setTimeout(() => {
                startCamera();
            }, 100);
            return () => clearTimeout(timer);
        } else {
            stopCamera();
        }
        
        return () => stopCamera();
    }, [step, startCamera, stopCamera]);

    // Simulate scanning animation loop
    useEffect(() => {
        if (step === 'scanning') {
            const interval = setInterval(() => {
                setScanLinePos(prev => (prev + 5) % 100);
            }, 50);
            return () => clearInterval(interval);
        }
    }, [step]);

    // Capture image from camera
    const captureImage = (): string | null => {
        if (!videoRef.current || !canvasRef.current) return null;
        
        const video = videoRef.current;
        const canvas = canvasRef.current;
        
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        
        ctx.drawImage(video, 0, 0);
        return canvas.toDataURL('image/jpeg', 0.8);
    };

    // Handle capture button click
    const handleCapture = async () => {
        setError(null);
        const imageData = captureImage();
        
        if (!imageData) {
            setError('Failed to capture image');
            return;
        }
        
        await processImage(imageData);
    };

    // Process image with AI
    const processImage = async (imageData: string) => {
        setStep('scanning');
        
        try {
            const result = await scanDocument(imageData);
            
            if (result.success && result.document) {
                setScannedResult(result.document);
                setStep('result');
            } else {
                setError(result.error || 'Failed to analyze document');
                setStep('camera');
            }
        } catch (err) {
            setError('Failed to process image');
            setStep('camera');
        }
    };

    // Handle file upload
    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        
        setError(null);
        
        const reader = new FileReader();
        reader.onload = async (e) => {
            const imageData = e.target?.result as string;
            await processImage(imageData);
        };
        reader.readAsDataURL(file);
    };

    const handleReset = () => {
        setScannedResult(null);
        setError(null);
        setStep('camera');
    };

    if (step === 'result' && scannedResult) {
        return <ResultView document={scannedResult} onReset={handleReset} />;
    }

    if (step === 'history') {
        return <HistoryView onBack={() => setStep('camera')} />;
    }

    return (
        <div className="flex flex-col h-[calc(100vh-80px)] -mx-4 -mt-4 bg-black relative overflow-hidden">
            {/* Hidden canvas for image capture */}
            <canvas ref={canvasRef} className="hidden" />
            
            {/* Hidden file input */}
            <input 
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
            />

            {/* Camera Header */}
            <div className="absolute top-0 left-0 right-0 p-4 z-20 flex justify-between items-center bg-gradient-to-b from-black/60 to-transparent">
                <button 
                    onClick={() => setStep('history')}
                    className="p-2 text-white/80 hover:text-white rounded-full bg-black/20 backdrop-blur-md"
                >
                    <FileText size={24} />
                </button>
                <div className="bg-black/40 backdrop-blur-md px-3 py-1 rounded-full border border-white/10">
                    <span className="text-xs text-white font-medium flex items-center gap-1">
                        <ScanLine size={12} className="text-teal-400" />
                        AI Text Recognition
                    </span>
                </div>
                <button 
                    onClick={() => setFlash(!flash)}
                    className={`p-2 rounded-full transition-colors ${flash ? 'text-yellow-400 bg-yellow-400/20' : 'text-white/80 bg-black/20'}`}
                >
                    <Zap size={24} fill={flash ? "currentColor" : "none"} />
                </button>
            </div>

            {/* Main Viewfinder Area */}
            <div className="flex-1 relative bg-slate-900">
                {/* Live Camera Feed - always render video element */}
                <video 
                    ref={videoRef}
                    autoPlay 
                    playsInline 
                    muted
                    className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
                />
                
                {/* Loading overlay */}
                {!cameraReady && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-800">
                        <div className="text-center text-white/60">
                            {error ? (
                                <>
                                    <AlertTriangle size={48} className="mx-auto mb-2 text-amber-500" />
                                    <p className="text-sm px-4">{error}</p>
                                    <button 
                                        onClick={() => fileInputRef.current?.click()}
                                        className="mt-4 px-4 py-2 bg-teal-600 text-white rounded-lg text-sm font-medium"
                                    >
                                        Upload Image Instead
                                    </button>
                                </>
                            ) : (
                                <>
                                    <RefreshCw size={48} className="mx-auto mb-2 opacity-50 animate-spin" />
                                    <p className="text-sm">Starting camera...</p>
                                </>
                            )}
                        </div>
                    </div>
                )}
                
                {/* Viewfinder Overlay */}
                <div className="absolute inset-0 flex flex-col items-center justify-center p-8">
                    <div className="relative w-full aspect-[3/4] max-h-[60vh] border-2 border-white/30 rounded-3xl overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.5)_inset]">
                        
                        {/* Corner Brackets */}
                        <div className="absolute top-4 left-4 w-8 h-8 border-t-4 border-l-4 border-teal-500 rounded-tl-lg"></div>
                        <div className="absolute top-4 right-4 w-8 h-8 border-t-4 border-r-4 border-teal-500 rounded-tr-lg"></div>
                        <div className="absolute bottom-4 left-4 w-8 h-8 border-b-4 border-l-4 border-teal-500 rounded-bl-lg"></div>
                        <div className="absolute bottom-4 right-4 w-8 h-8 border-b-4 border-r-4 border-teal-500 rounded-br-lg"></div>

                        {/* Scanning Laser Line */}
                        {(step === 'scanning') && (
                            <div 
                                className="absolute left-0 right-0 h-1 bg-teal-400 shadow-[0_0_15px_rgba(45,212,191,0.8)] z-10"
                                style={{ top: `${scanLinePos}%`, transition: 'top 0.05s linear' }}
                            ></div>
                        )}
                        
                        {/* Scanning Text Overlay */}
                        {step === 'scanning' && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
                                <div className="text-center">
                                    <RefreshCw size={32} className="text-teal-400 animate-spin mx-auto mb-2" />
                                    <p className="text-teal-50 font-bold text-lg tracking-wide animate-pulse">Analyzing Document...</p>
                                </div>
                            </div>
                        )}
                    </div>
                    
                    {step === 'camera' && cameraReady && (
                        <p className="text-white/90 text-sm font-medium mt-6 bg-black/40 px-4 py-2 rounded-lg backdrop-blur-md">
                            Align medicine or document within the frame
                        </p>
                    )}
                </div>
            </div>

            {/* Bottom Controls */}
            <div className="bg-black text-white p-6 pb-8 flex flex-col items-center gap-6 rounded-t-[2rem] -mt-6 relative z-10">
                <div className="w-12 h-1 bg-slate-800 rounded-full mb-2"></div>
                
                <div className="flex justify-between items-center w-full px-4">
                    {/* Upload Button */}
                    <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="w-12 h-12 bg-slate-800 rounded-xl flex items-center justify-center text-slate-400 active:scale-95 transition-transform"
                    >
                        <Upload size={24} />
                    </button>
                    
                    {/* Shutter Button */}
                    <button 
                        onClick={handleCapture}
                        disabled={step === 'scanning' || !cameraReady}
                        className={`w-20 h-20 rounded-full border-4 border-white/20 flex items-center justify-center transition-all duration-300 ${step === 'scanning' || !cameraReady ? 'scale-90 opacity-50' : 'active:scale-95'}`}
                    >
                        <div className="w-16 h-16 bg-white rounded-full shadow-[0_0_20px_rgba(255,255,255,0.4)]"></div>
                    </button>
                    
                    <button 
                        onClick={() => setStep('history')}
                        className="w-12 h-12 bg-slate-800 rounded-xl flex items-center justify-center text-slate-400 active:scale-95 transition-transform"
                    >
                        <Info size={24} />
                    </button>
                </div>
            </div>
        </div>
    );
};

// Result view for displaying scanned document details
const ResultView: React.FC<{ document: ScannedDocument; onReset: () => void }> = ({ document, onReset }) => {
    const formatDate = (date: Date) => {
        return new Date(date).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const getDocTypeIcon = () => {
        switch (document.type) {
            case 'prescription': return <Pill size={24} className="text-teal-600" />;
            case 'lab_report': return <Activity size={24} className="text-blue-600" />;
            case 'medicine': return <Pill size={24} className="text-purple-600" />;
            default: return <FileText size={24} className="text-slate-600" />;
        }
    };

    const getDocTypeColor = () => {
        switch (document.type) {
            case 'prescription': return 'bg-teal-50 text-teal-700 border-teal-100';
            case 'lab_report': return 'bg-blue-50 text-blue-700 border-blue-100';
            case 'medicine': return 'bg-purple-50 text-purple-700 border-purple-100';
            default: return 'bg-slate-50 text-slate-700 border-slate-100';
        }
    };

    return (
        <div className="animate-slideUp bg-slate-50 min-h-screen -mx-4 -mt-4 pb-20">
            {/* Header */}
            <div className="h-32 relative bg-gradient-to-br from-teal-600 to-teal-700 overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-t from-slate-50 via-transparent to-transparent"></div>
                
                <button onClick={onReset} className="absolute top-4 left-4 p-2 bg-white/20 backdrop-blur-md rounded-full text-white hover:bg-white/30 transition-colors">
                    <ArrowLeft size={24} />
                </button>
                
                <div className="absolute top-4 right-4 bg-white/20 backdrop-blur-md px-3 py-1 rounded-full">
                    <span className="text-white text-xs font-medium flex items-center gap-1">
                        <CheckCircle size={12} /> Saved to Memory
                    </span>
                </div>
            </div>

            <div className="px-4 -mt-12 relative z-10 space-y-6">
                {/* Title Card */}
                <div className="bg-white rounded-[2rem] p-6 shadow-xl shadow-slate-200/50 border border-slate-100">
                    <div className="flex items-start gap-4 mb-4">
                        <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
                            {getDocTypeIcon()}
                        </div>
                        <div className="flex-1">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wide ${getDocTypeColor()}`}>
                                {document.type.replace('_', ' ')}
                            </span>
                            <h1 className="text-xl font-bold text-slate-900 leading-tight mt-1">
                                {document.title || 'Scanned Document'}
                            </h1>
                            <p className="text-slate-400 text-xs mt-1">{formatDate(document.scannedAt)}</p>
                        </div>
                    </div>

                    {/* Summary */}
                    {document.summary && (
                        <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                            <h3 className="font-semibold text-slate-700 text-sm mb-2">AI Summary</h3>
                            <p className="text-slate-600 text-sm leading-relaxed">{document.summary}</p>
                        </div>
                    )}
                </div>

                {/* Medicines Found */}
                {document.medicines && document.medicines.length > 0 && (
                    <div className="space-y-3">
                        <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider px-1">
                            Medicines Found ({document.medicines.length})
                        </h3>
                        
                        {document.medicines.map((med, index) => (
                            <div key={index} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                                <div className="flex items-start gap-3">
                                    <div className="w-10 h-10 bg-teal-50 text-teal-600 rounded-full flex items-center justify-center flex-shrink-0">
                                        <Pill size={18} />
                                    </div>
                                    <div className="flex-1">
                                        <h4 className="font-bold text-slate-900">{med.name}</h4>
                                        {med.dosage && <p className="text-slate-500 text-sm">{med.dosage}</p>}
                                        {med.frequency && <p className="text-slate-400 text-xs mt-1">{med.frequency}</p>}
                                        {med.purpose && (
                                            <p className="text-teal-600 text-xs mt-2 bg-teal-50 inline-block px-2 py-1 rounded-full">
                                                {med.purpose}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Lab Results Found */}
                {document.labResults && document.labResults.length > 0 && (
                    <div className="space-y-3">
                        <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider px-1">
                            Lab Results ({document.labResults.length})
                        </h3>
                        
                        {document.labResults.map((result, index) => (
                            <div key={index} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                                <div className="flex items-center justify-between mb-2">
                                    <h4 className="font-bold text-slate-900">{result.testName}</h4>
                                    {result.isAbnormal && (
                                        <span className="bg-amber-50 text-amber-700 text-xs px-2 py-0.5 rounded-full flex items-center gap-1">
                                            <AlertTriangle size={10} /> Abnormal
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-baseline gap-2">
                                    <span className={`text-2xl font-bold ${result.isAbnormal ? 'text-amber-600' : 'text-slate-900'}`}>
                                        {result.value}
                                    </span>
                                    <span className="text-slate-400 text-sm">{result.unit}</span>
                                </div>
                                {result.normalRange && (
                                    <p className="text-slate-400 text-xs mt-1">Normal: {result.normalRange}</p>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {/* Raw Extracted Text */}
                {document.rawText && (
                    <div className="space-y-3">
                        <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider px-1">Extracted Text</h3>
                        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                            <p className="text-slate-600 text-sm leading-relaxed whitespace-pre-wrap font-mono">
                                {document.rawText}
                            </p>
                        </div>
                    </div>
                )}

                {/* Info Banner */}
                <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 flex gap-3">
                    <div className="bg-emerald-100 p-2 rounded-full text-emerald-600 h-fit">
                        <Shield size={20} />
                    </div>
                    <div>
                        <h3 className="font-bold text-emerald-800 text-sm">Saved to Memory</h3>
                        <p className="text-emerald-700/80 text-xs mt-0.5 leading-relaxed">
                            This document is now available to the AI Assistant. Ask questions about your medications or reports anytime!
                        </p>
                    </div>
                </div>

                {/* Action Button */}
                <button 
                    onClick={onReset}
                    className="w-full bg-teal-600 text-white p-4 rounded-xl font-bold shadow-lg shadow-teal-200 active:scale-95 transition-transform flex items-center justify-center gap-2"
                >
                    <Camera size={20} />
                    Scan Another Document
                </button>
            </div>
        </div>
    );
};

// History view for showing all scanned documents
const HistoryView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
    const [documents, setDocuments] = useState<ScannedDocument[]>([]);

    useEffect(() => {
        setDocuments(getScannedDocuments());
    }, []);

    const formatDate = (date: Date) => {
        return new Date(date).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
    };

    const getDocTypeIcon = (type: string) => {
        switch (type) {
            case 'prescription': return <Pill size={18} className="text-teal-600" />;
            case 'lab_report': return <Activity size={18} className="text-blue-600" />;
            case 'medicine': return <Pill size={18} className="text-purple-600" />;
            default: return <FileText size={18} className="text-slate-600" />;
        }
    };

    return (
        <div className="bg-slate-50 min-h-screen -mx-4 -mt-4 pb-20">
            {/* Header */}
            <div className="bg-white border-b border-slate-100 p-4 flex items-center gap-4 sticky top-0 z-10">
                <button onClick={onBack} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                    <ArrowLeft size={24} className="text-slate-600" />
                </button>
                <div>
                    <h1 className="font-bold text-slate-900">Scan History</h1>
                    <p className="text-xs text-slate-500">{documents.length} documents saved</p>
                </div>
            </div>

            <div className="p-4 space-y-3">
                {documents.length === 0 ? (
                    <div className="text-center py-16">
                        <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <FileText size={32} className="text-slate-400" />
                        </div>
                        <h3 className="font-semibold text-slate-700 mb-1">No Documents Scanned</h3>
                        <p className="text-slate-500 text-sm">Scan medical documents, prescriptions, or lab reports to get started.</p>
                    </div>
                ) : (
                    documents.map((doc) => (
                        <div key={doc.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                            <div className="flex items-start gap-3">
                                <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center flex-shrink-0">
                                    {getDocTypeIcon(doc.type)}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="font-bold text-slate-900 truncate">{doc.title || 'Scanned Document'}</h3>
                                        <span className="text-xs text-slate-400 flex-shrink-0">{formatDate(doc.scannedAt)}</span>
                                    </div>
                                    <p className="text-slate-500 text-sm capitalize">{doc.type.replace('_', ' ')}</p>
                                    {doc.summary && (
                                        <p className="text-slate-400 text-xs mt-1 line-clamp-2">{doc.summary}</p>
                                    )}
                                    <div className="flex gap-2 mt-2">
                                        {doc.medicines && doc.medicines.length > 0 && (
                                            <span className="bg-teal-50 text-teal-700 text-xs px-2 py-0.5 rounded-full">
                                                {doc.medicines.length} medicines
                                            </span>
                                        )}
                                        {doc.labResults && doc.labResults.length > 0 && (
                                            <span className="bg-blue-50 text-blue-700 text-xs px-2 py-0.5 rounded-full">
                                                {doc.labResults.length} results
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Info Banner */}
            <div className="mx-4 bg-indigo-50 border border-indigo-100 rounded-xl p-4 flex gap-3">
                <Info size={20} className="text-indigo-600 flex-shrink-0 mt-0.5" />
                <p className="text-indigo-700/80 text-xs leading-relaxed">
                    All scanned documents are available to the AI Assistant. Go to the Assistant tab and ask questions about your medications or lab results!
                </p>
            </div>
        </div>
    );
};

export default ScanScreen;