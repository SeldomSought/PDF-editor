import React, { useState, useRef, useCallback, useEffect } from 'react';
import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { 
  FileUp, FilePlus, Combine, Split, RotateCw, RotateCcw, Trash2, 
  Download, ZoomIn, ZoomOut, ChevronLeft, ChevronRight, Eye,
  FileText, Image, Layers, Settings, Menu, X, Save, Edit3,
  Move, Type, Plus, Minus, RefreshCw, File, Folder, ArrowUp, ArrowDown
} from 'lucide-react';

// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

export default function PDFEditor() {
  // State management
  const [files, setFiles] = useState([]);
  const [activeFileIndex, setActiveFileIndex] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageImages, setPageImages] = useState([]);
  const [selectedPages, setSelectedPages] = useState(new Set());
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('pages');
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [annotations, setAnnotations] = useState([]);
  const [currentAnnotation, setCurrentAnnotation] = useState(null);
  const [tool, setTool] = useState('select');
  
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const combineInputRef = useRef(null);

  // Show notification
  const showNotification = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  // Load PDF and render pages
  const loadPDF = async (arrayBuffer, fileName) => {
    setLoading(true);
    try {
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      setPdfDoc(pdf);
      setTotalPages(pdf.numPages);
      setCurrentPage(1);
      
      // Generate thumbnails for all pages
      const images = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const scale = 0.3;
        const viewport = page.getViewport({ scale });
        
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        
        await page.render({ canvasContext: context, viewport }).promise;
        images.push(canvas.toDataURL());
      }
      setPageImages(images);
      
      // Render first page
      await renderPage(pdf, 1);
      
      // Store the file
      const newFile = {
        name: fileName,
        data: arrayBuffer,
        pages: pdf.numPages
      };
      
      setFiles(prev => [...prev, newFile]);
      setActiveFileIndex(files.length);
      
      showNotification(`Loaded "${fileName}" successfully`);
    } catch (error) {
      console.error('Error loading PDF:', error);
      showNotification('Failed to load PDF', 'error');
    }
    setLoading(false);
  };

  // Render a specific page
  const renderPage = async (pdf, pageNum) => {
    if (!pdf || !canvasRef.current) return;
    
    const page = await pdf.getPage(pageNum);
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    
    const viewport = page.getViewport({ scale: zoom * 1.5 });
    canvas.height = viewport.height;
    canvas.width = viewport.width;
    
    context.clearRect(0, 0, canvas.width, canvas.height);
    
    await page.render({
      canvasContext: context,
      viewport: viewport
    }).promise;
  };

  // Re-render when page or zoom changes
  useEffect(() => {
    if (pdfDoc) {
      renderPage(pdfDoc, currentPage);
    }
  }, [currentPage, zoom, pdfDoc]);

  // Handle file upload
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (file && file.type === 'application/pdf') {
      const arrayBuffer = await file.arrayBuffer();
      await loadPDF(arrayBuffer, file.name);
    }
    e.target.value = '';
  };

  // Handle multiple files for combining
  const handleCombineUpload = async (e) => {
    const uploadedFiles = Array.from(e.target.files);
    if (uploadedFiles.length < 2) {
      showNotification('Please select at least 2 PDF files to combine', 'error');
      return;
    }
    
    setLoading(true);
    try {
      const mergedPdf = await PDFDocument.create();
      
      for (const file of uploadedFiles) {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await PDFDocument.load(arrayBuffer);
        const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
        copiedPages.forEach(page => mergedPdf.addPage(page));
      }
      
      const mergedBytes = await mergedPdf.save();
      await loadPDF(mergedBytes, 'combined.pdf');
      showNotification(`Combined ${uploadedFiles.length} PDFs successfully`);
    } catch (error) {
      console.error('Error combining PDFs:', error);
      showNotification('Failed to combine PDFs', 'error');
    }
    setLoading(false);
    e.target.value = '';
  };

  // Navigation functions
  const goToPage = (page) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  const nextPage = () => goToPage(currentPage + 1);
  const prevPage = () => goToPage(currentPage - 1);

  // Zoom functions
  const zoomIn = () => setZoom(prev => Math.min(prev + 0.25, 3));
  const zoomOut = () => setZoom(prev => Math.max(prev - 0.25, 0.5));
  const resetZoom = () => setZoom(1);

  // Toggle page selection
  const togglePageSelection = (pageIndex) => {
    setSelectedPages(prev => {
      const newSet = new Set(prev);
      if (newSet.has(pageIndex)) {
        newSet.delete(pageIndex);
      } else {
        newSet.add(pageIndex);
      }
      return newSet;
    });
  };

  // Select all pages
  const selectAllPages = () => {
    const allPages = new Set(Array.from({ length: totalPages }, (_, i) => i));
    setSelectedPages(allPages);
  };

  // Clear selection
  const clearSelection = () => setSelectedPages(new Set());

  // Rotate selected pages
  const rotatePages = async (direction = 1) => {
    if (selectedPages.size === 0 && files.length > 0) {
      // Rotate current page if none selected
      selectedPages.add(currentPage - 1);
    }
    
    if (files.length === 0 || !files[activeFileIndex]) return;
    
    setLoading(true);
    try {
      const pdfBytes = files[activeFileIndex].data;
      const pdfDocEdit = await PDFDocument.load(pdfBytes);
      const pages = pdfDocEdit.getPages();
      
      const pagesToRotate = selectedPages.size > 0 ? 
        Array.from(selectedPages) : [currentPage - 1];
      
      pagesToRotate.forEach(pageIndex => {
        if (pageIndex >= 0 && pageIndex < pages.length) {
          const page = pages[pageIndex];
          const currentRotation = page.getRotation().angle;
          page.setRotation(degrees(currentRotation + (direction * 90)));
        }
      });
      
      const newPdfBytes = await pdfDocEdit.save();
      
      // Update the file
      const updatedFiles = [...files];
      updatedFiles[activeFileIndex] = {
        ...updatedFiles[activeFileIndex],
        data: newPdfBytes
      };
      setFiles(updatedFiles);
      
      // Reload the PDF
      await loadPDF(newPdfBytes, files[activeFileIndex].name);
      clearSelection();
      showNotification('Pages rotated successfully');
    } catch (error) {
      console.error('Error rotating pages:', error);
      showNotification('Failed to rotate pages', 'error');
    }
    setLoading(false);
  };

  // Delete selected pages
  const deletePages = async () => {
    if (selectedPages.size === 0 || files.length === 0) {
      showNotification('Please select pages to delete', 'error');
      return;
    }
    
    if (selectedPages.size >= totalPages) {
      showNotification('Cannot delete all pages', 'error');
      return;
    }
    
    setLoading(true);
    try {
      const pdfBytes = files[activeFileIndex].data;
      const pdfDocEdit = await PDFDocument.load(pdfBytes);
      
      // Get pages to keep (reverse order to avoid index shifting)
      const pagesToDelete = Array.from(selectedPages).sort((a, b) => b - a);
      pagesToDelete.forEach(pageIndex => {
        pdfDocEdit.removePage(pageIndex);
      });
      
      const newPdfBytes = await pdfDocEdit.save();
      
      // Update the file
      const updatedFiles = [...files];
      updatedFiles[activeFileIndex] = {
        ...updatedFiles[activeFileIndex],
        data: newPdfBytes
      };
      setFiles(updatedFiles);
      
      // Reload the PDF
      await loadPDF(newPdfBytes, files[activeFileIndex].name);
      clearSelection();
      showNotification(`Deleted ${pagesToDelete.length} page(s)`);
    } catch (error) {
      console.error('Error deleting pages:', error);
      showNotification('Failed to delete pages', 'error');
    }
    setLoading(false);
  };

  // Extract selected pages as new PDF
  const extractPages = async () => {
    if (selectedPages.size === 0) {
      showNotification('Please select pages to extract', 'error');
      return;
    }
    
    setLoading(true);
    try {
      const pdfBytes = files[activeFileIndex].data;
      const sourcePdf = await PDFDocument.load(pdfBytes);
      const newPdf = await PDFDocument.create();
      
      const pageIndices = Array.from(selectedPages).sort((a, b) => a - b);
      const copiedPages = await newPdf.copyPages(sourcePdf, pageIndices);
      copiedPages.forEach(page => newPdf.addPage(page));
      
      const newPdfBytes = await newPdf.save();
      await loadPDF(newPdfBytes, `extracted_${files[activeFileIndex].name}`);
      clearSelection();
      showNotification(`Extracted ${pageIndices.length} page(s)`);
    } catch (error) {
      console.error('Error extracting pages:', error);
      showNotification('Failed to extract pages', 'error');
    }
    setLoading(false);
  };

  // Split PDF into individual pages
  const splitPDF = async () => {
    if (files.length === 0) return;
    
    setLoading(true);
    try {
      const pdfBytes = files[activeFileIndex].data;
      const sourcePdf = await PDFDocument.load(pdfBytes);
      const pageCount = sourcePdf.getPageCount();
      
      const splitFiles = [];
      for (let i = 0; i < pageCount; i++) {
        const newPdf = await PDFDocument.create();
        const [copiedPage] = await newPdf.copyPages(sourcePdf, [i]);
        newPdf.addPage(copiedPage);
        
        const newPdfBytes = await newPdf.save();
        splitFiles.push({
          name: `page_${i + 1}.pdf`,
          data: newPdfBytes,
          pages: 1
        });
      }
      
      setFiles(prev => [...prev, ...splitFiles]);
      showNotification(`Split into ${pageCount} individual files`);
    } catch (error) {
      console.error('Error splitting PDF:', error);
      showNotification('Failed to split PDF', 'error');
    }
    setLoading(false);
  };

  // Reorder pages (move up/down)
  const movePageUp = async (pageIndex) => {
    if (pageIndex <= 0) return;
    await reorderPages(pageIndex, pageIndex - 1);
  };

  const movePageDown = async (pageIndex) => {
    if (pageIndex >= totalPages - 1) return;
    await reorderPages(pageIndex, pageIndex + 1);
  };

  const reorderPages = async (fromIndex, toIndex) => {
    setLoading(true);
    try {
      const pdfBytes = files[activeFileIndex].data;
      const sourcePdf = await PDFDocument.load(pdfBytes);
      const newPdf = await PDFDocument.create();
      
      // Create new page order
      const pageOrder = Array.from({ length: sourcePdf.getPageCount() }, (_, i) => i);
      const [removed] = pageOrder.splice(fromIndex, 1);
      pageOrder.splice(toIndex, 0, removed);
      
      const copiedPages = await newPdf.copyPages(sourcePdf, pageOrder);
      copiedPages.forEach(page => newPdf.addPage(page));
      
      const newPdfBytes = await newPdf.save();
      
      const updatedFiles = [...files];
      updatedFiles[activeFileIndex] = {
        ...updatedFiles[activeFileIndex],
        data: newPdfBytes
      };
      setFiles(updatedFiles);
      
      await loadPDF(newPdfBytes, files[activeFileIndex].name);
      showNotification('Page reordered');
    } catch (error) {
      console.error('Error reordering pages:', error);
      showNotification('Failed to reorder pages', 'error');
    }
    setLoading(false);
  };

  // Add text annotation
  const addTextAnnotation = async () => {
    if (files.length === 0) return;
    
    const text = prompt('Enter text to add:');
    if (!text) return;
    
    setLoading(true);
    try {
      const pdfBytes = files[activeFileIndex].data;
      const pdfDocEdit = await PDFDocument.load(pdfBytes);
      const pages = pdfDocEdit.getPages();
      const currentPageObj = pages[currentPage - 1];
      
      const font = await pdfDocEdit.embedFont(StandardFonts.Helvetica);
      const { width, height } = currentPageObj.getSize();
      
      currentPageObj.drawText(text, {
        x: 50,
        y: height - 50,
        size: 16,
        font: font,
        color: rgb(0, 0, 0),
      });
      
      const newPdfBytes = await pdfDocEdit.save();
      
      const updatedFiles = [...files];
      updatedFiles[activeFileIndex] = {
        ...updatedFiles[activeFileIndex],
        data: newPdfBytes
      };
      setFiles(updatedFiles);
      
      await loadPDF(newPdfBytes, files[activeFileIndex].name);
      showNotification('Text added successfully');
    } catch (error) {
      console.error('Error adding text:', error);
      showNotification('Failed to add text', 'error');
    }
    setLoading(false);
  };

  // Export functions
  const downloadPDF = () => {
    if (files.length === 0) return;
    
    const blob = new Blob([files[activeFileIndex].data], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = files[activeFileIndex].name;
    a.click();
    URL.revokeObjectURL(url);
    showNotification('PDF downloaded');
  };

  const exportAsImages = async () => {
    if (!pdfDoc) return;
    
    setLoading(true);
    try {
      for (let i = 1; i <= totalPages; i++) {
        const page = await pdfDoc.getPage(i);
        const scale = 2;
        const viewport = page.getViewport({ scale });
        
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        
        await page.render({ canvasContext: context, viewport }).promise;
        
        const link = document.createElement('a');
        link.download = `page_${i}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      }
      showNotification('Pages exported as images');
    } catch (error) {
      console.error('Error exporting images:', error);
      showNotification('Failed to export images', 'error');
    }
    setLoading(false);
  };

  const exportAsText = async () => {
    if (!pdfDoc) return;
    
    setLoading(true);
    try {
      let fullText = '';
      for (let i = 1; i <= totalPages; i++) {
        const page = await pdfDoc.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map(item => item.str).join(' ');
        fullText += `--- Page ${i} ---\n${pageText}\n\n`;
      }
      
      const blob = new Blob([fullText], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = files[activeFileIndex].name.replace('.pdf', '.txt');
      a.click();
      URL.revokeObjectURL(url);
      showNotification('Exported as text');
    } catch (error) {
      console.error('Error exporting text:', error);
      showNotification('Failed to export text', 'error');
    }
    setLoading(false);
  };

  // Switch active file
  const switchFile = async (index) => {
    if (index >= 0 && index < files.length) {
      setActiveFileIndex(index);
      await loadPDF(files[index].data, files[index].name);
    }
  };

  // Close file
  const closeFile = (index) => {
    const newFiles = files.filter((_, i) => i !== index);
    setFiles(newFiles);
    
    if (newFiles.length === 0) {
      setPdfDoc(null);
      setPageImages([]);
      setTotalPages(0);
      setCurrentPage(1);
    } else if (activeFileIndex >= newFiles.length) {
      switchFile(newFiles.length - 1);
    } else if (activeFileIndex === index) {
      switchFile(0);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-gray-900 text-white">
      {/* Notification */}
      {notification && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-2 rounded-lg shadow-lg ${
          notification.type === 'error' ? 'bg-red-600' : 'bg-green-600'
        }`}>
          {notification.message}
        </div>
      )}
      
      {/* Loading overlay */}
      {loading && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-40">
          <div className="bg-gray-800 rounded-lg p-6 flex items-center gap-3">
            <RefreshCw className="w-6 h-6 animate-spin" />
            <span>Processing...</span>
          </div>
        </div>
      )}

      {/* Top Toolbar */}
      <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 hover:bg-gray-700 rounded">
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-xl font-semibold text-blue-400">PDF Studio</h1>
          </div>
          
          {/* Main Actions */}
          <div className="flex items-center gap-1">
            <input type="file" ref={fileInputRef} accept=".pdf" onChange={handleFileUpload} className="hidden" />
            <input type="file" ref={combineInputRef} accept=".pdf" multiple onChange={handleCombineUpload} className="hidden" />
            
            <button onClick={() => fileInputRef.current?.click()} className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg">
              <FileUp className="w-4 h-4" /> Open
            </button>
            
            <button onClick={() => combineInputRef.current?.click()} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-700 rounded-lg">
              <Combine className="w-4 h-4" /> Combine
            </button>
            
            <button onClick={splitPDF} disabled={files.length === 0} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-700 rounded-lg disabled:opacity-50">
              <Split className="w-4 h-4" /> Split
            </button>
            
            <div className="w-px h-6 bg-gray-600 mx-2" />
            
            <button onClick={() => rotatePages(-1)} disabled={files.length === 0} className="p-2 hover:bg-gray-700 rounded disabled:opacity-50" title="Rotate Left">
              <RotateCcw className="w-5 h-5" />
            </button>
            <button onClick={() => rotatePages(1)} disabled={files.length === 0} className="p-2 hover:bg-gray-700 rounded disabled:opacity-50" title="Rotate Right">
              <RotateCw className="w-5 h-5" />
            </button>
            <button onClick={deletePages} disabled={files.length === 0 || selectedPages.size === 0} className="p-2 hover:bg-gray-700 rounded disabled:opacity-50 text-red-400" title="Delete Selected">
              <Trash2 className="w-5 h-5" />
            </button>
            
            <div className="w-px h-6 bg-gray-600 mx-2" />
            
            <button onClick={addTextAnnotation} disabled={files.length === 0} className="p-2 hover:bg-gray-700 rounded disabled:opacity-50" title="Add Text">
              <Type className="w-5 h-5" />
            </button>
          </div>
          
          {/* Export Actions */}
          <div className="flex items-center gap-1">
            <button onClick={downloadPDF} disabled={files.length === 0} className="flex items-center gap-2 px-3 py-2 bg-green-600 hover:bg-green-700 rounded-lg disabled:opacity-50">
              <Download className="w-4 h-4" /> Save PDF
            </button>
            
            <div className="relative group">
              <button className="flex items-center gap-2 px-3 py-2 hover:bg-gray-700 rounded-lg">
                <FileText className="w-4 h-4" /> Export
              </button>
              <div className="absolute right-0 top-full mt-1 bg-gray-800 border border-gray-700 rounded-lg shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-20 min-w-48">
                <button onClick={exportAsImages} disabled={files.length === 0} className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-700 text-left disabled:opacity-50">
                  <Image className="w-4 h-4" /> Export as Images
                </button>
                <button onClick={exportAsText} disabled={files.length === 0} className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-700 text-left disabled:opacity-50">
                  <FileText className="w-4 h-4" /> Export as Text
                </button>
                <button onClick={extractPages} disabled={files.length === 0 || selectedPages.size === 0} className="w-full flex items-center gap-2 px-4 py-2 hover:bg-gray-700 text-left disabled:opacity-50">
                  <FilePlus className="w-4 h-4" /> Extract Selected Pages
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* File Tabs */}
      {files.length > 0 && (
        <div className="bg-gray-850 border-b border-gray-700 px-2 py-1 flex gap-1 overflow-x-auto" style={{ backgroundColor: '#1f2937' }}>
          {files.map((file, index) => (
            <div
              key={index}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-t-lg cursor-pointer text-sm ${
                index === activeFileIndex ? 'bg-gray-700 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-750'
              }`}
              onClick={() => switchFile(index)}
            >
              <File className="w-4 h-4" />
              <span className="max-w-32 truncate">{file.name}</span>
              <button 
                onClick={(e) => { e.stopPropagation(); closeFile(index); }}
                className="hover:bg-gray-600 rounded p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        {sidebarOpen && (
          <div className="w-64 bg-gray-800 border-r border-gray-700 flex flex-col">
            {/* Sidebar Tabs */}
            <div className="flex border-b border-gray-700">
              <button
                onClick={() => setActiveTab('pages')}
                className={`flex-1 px-4 py-3 text-sm ${activeTab === 'pages' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:bg-gray-750'}`}
              >
                <Layers className="w-4 h-4 mx-auto" />
              </button>
              <button
                onClick={() => setActiveTab('files')}
                className={`flex-1 px-4 py-3 text-sm ${activeTab === 'files' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:bg-gray-750'}`}
              >
                <Folder className="w-4 h-4 mx-auto" />
              </button>
            </div>

            {/* Page Thumbnails */}
            {activeTab === 'pages' && (
              <div className="flex-1 overflow-y-auto p-2">
                {totalPages > 0 && (
                  <div className="flex gap-2 mb-3">
                    <button onClick={selectAllPages} className="text-xs px-2 py-1 bg-gray-700 rounded hover:bg-gray-600">
                      Select All
                    </button>
                    <button onClick={clearSelection} className="text-xs px-2 py-1 bg-gray-700 rounded hover:bg-gray-600">
                      Clear
                    </button>
                  </div>
                )}
                
                <div className="space-y-2">
                  {pageImages.map((img, index) => (
                    <div
                      key={index}
                      className={`relative group rounded-lg overflow-hidden cursor-pointer border-2 transition-all ${
                        selectedPages.has(index) ? 'border-blue-500' :
                        currentPage === index + 1 ? 'border-blue-400' : 'border-transparent hover:border-gray-600'
                      }`}
                      onClick={() => goToPage(index + 1)}
                    >
                      <img src={img} alt={`Page ${index + 1}`} className="w-full" />
                      
                      {/* Page number overlay */}
                      <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-center text-xs py-1">
                        Page {index + 1}
                      </div>
                      
                      {/* Selection checkbox */}
                      <div
                        className="absolute top-2 left-2 w-5 h-5 rounded border-2 flex items-center justify-center bg-gray-900/70"
                        onClick={(e) => { e.stopPropagation(); togglePageSelection(index); }}
                      >
                        {selectedPages.has(index) && <div className="w-3 h-3 bg-blue-500 rounded-sm" />}
                      </div>
                      
                      {/* Reorder buttons */}
                      <div className="absolute top-2 right-2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => { e.stopPropagation(); movePageUp(index); }}
                          disabled={index === 0}
                          className="p-1 bg-gray-800/90 rounded hover:bg-gray-700 disabled:opacity-50"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); movePageDown(index); }}
                          disabled={index === totalPages - 1}
                          className="p-1 bg-gray-800/90 rounded hover:bg-gray-700 disabled:opacity-50"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Files List */}
            {activeTab === 'files' && (
              <div className="flex-1 overflow-y-auto p-2">
                <div className="space-y-1">
                  {files.map((file, index) => (
                    <div
                      key={index}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer ${
                        index === activeFileIndex ? 'bg-blue-600' : 'hover:bg-gray-700'
                      }`}
                      onClick={() => switchFile(index)}
                    >
                      <File className="w-4 h-4 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="truncate text-sm">{file.name}</div>
                        <div className="text-xs text-gray-400">{file.pages} pages</div>
                      </div>
                      <button
                        onClick={(e) => { e.stopPropagation(); closeFile(index); }}
                        className="p-1 hover:bg-gray-600 rounded"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  
                  {files.length === 0 && (
                    <div className="text-center text-gray-500 py-8">
                      <Folder className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      <p className="text-sm">No files open</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Main Viewer */}
        <div className="flex-1 flex flex-col bg-gray-950">
          {/* Viewer Toolbar */}
          {files.length > 0 && (
            <div className="bg-gray-800 border-b border-gray-700 px-4 py-2 flex items-center justify-between">
              {/* Page Navigation */}
              <div className="flex items-center gap-2">
                <button onClick={prevPage} disabled={currentPage <= 1} className="p-1 hover:bg-gray-700 rounded disabled:opacity-50">
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={currentPage}
                    onChange={(e) => goToPage(parseInt(e.target.value) || 1)}
                    className="w-12 bg-gray-700 text-center rounded px-2 py-1 text-sm"
                    min={1}
                    max={totalPages}
                  />
                  <span className="text-gray-400">of {totalPages}</span>
                </div>
                <button onClick={nextPage} disabled={currentPage >= totalPages} className="p-1 hover:bg-gray-700 rounded disabled:opacity-50">
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              {/* Zoom Controls */}
              <div className="flex items-center gap-2">
                <button onClick={zoomOut} className="p-1 hover:bg-gray-700 rounded">
                  <Minus className="w-5 h-5" />
                </button>
                <span className="w-16 text-center text-sm">{Math.round(zoom * 100)}%</span>
                <button onClick={zoomIn} className="p-1 hover:bg-gray-700 rounded">
                  <Plus className="w-5 h-5" />
                </button>
                <button onClick={resetZoom} className="p-1 hover:bg-gray-700 rounded text-xs px-2">
                  Fit
                </button>
              </div>

              {/* Selection Info */}
              <div className="text-sm text-gray-400">
                {selectedPages.size > 0 && `${selectedPages.size} page(s) selected`}
              </div>
            </div>
          )}

          {/* Canvas Area */}
          <div className="flex-1 overflow-auto flex items-center justify-center p-4">
            {files.length === 0 ? (
              <div className="text-center">
                <div className="w-32 h-32 mx-auto mb-6 rounded-full bg-gray-800 flex items-center justify-center">
                  <FileUp className="w-16 h-16 text-gray-600" />
                </div>
                <h2 className="text-2xl font-semibold mb-2">Welcome to PDF Studio</h2>
                <p className="text-gray-400 mb-6 max-w-md">
                  Open, edit, combine, split, and export PDFs with ease. 
                  Get started by opening a PDF file.
                </p>
                <div className="flex gap-4 justify-center">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg"
                  >
                    <FileUp className="w-5 h-5" /> Open PDF
                  </button>
                  <button
                    onClick={() => combineInputRef.current?.click()}
                    className="flex items-center gap-2 px-6 py-3 bg-gray-700 hover:bg-gray-600 rounded-lg"
                  >
                    <Combine className="w-5 h-5" /> Combine PDFs
                  </button>
                </div>
              </div>
            ) : (
              <div className="shadow-2xl">
                <canvas ref={canvasRef} className="bg-white" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Status Bar */}
      <div className="bg-gray-800 border-t border-gray-700 px-4 py-1 text-xs text-gray-400 flex justify-between">
        <div>
          {files.length > 0 && `${files[activeFileIndex]?.name || 'No file'}`}
        </div>
        <div className="flex gap-4">
          {files.length > 0 && (
            <>
              <span>Page {currentPage} of {totalPages}</span>
              <span>Zoom: {Math.round(zoom * 100)}%</span>
              <span>{files.length} file(s) open</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
