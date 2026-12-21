import { lazy } from 'react'
import { KINDS } from '../lib/kinds'
import { PICTURE_EXTENSIONS, extensionOf } from '../lib/platform'
import { languageOf } from '../lib/languages'

// Which viewer shows which kind of file, each loaded only when such a file is opened.
const PdfView = lazy(() => import('./PdfView'))
const GbrView = lazy(() => import('./Turned').then(m => ({ default: m.GbrView })))
const AmfView = lazy(() => import('./Turned').then(m => ({ default: m.AmfView })))
const BookView = lazy(() => import('./BookView'))
const OfficeView = lazy(() => import('./OfficeView'))
const DjvuView = lazy(() => import('./DjvuView'))
const PptView = lazy(() => import('./PptView'))
const TextView = lazy(() => import('./TextView'))
const WebView = lazy(() => import('./WebView'))
const ImageView = lazy(() => import('./ImageView'))
const CodeView = lazy(() => import('./CodeView'))
const OdpView = lazy(() => import('./OdpView'))
const TurnedView = lazy(() => import('./Turned'))
// Kinds only some readers have, each shown by an open-source viewer fetched on first use (viewers/AddonViews.tsx).
const addonView = <K extends string>(name: K) => lazy(() => import('./AddonViews').then(m => ({ default: (m as unknown as Record<K, React.ComponentType<{ file: File }>>)[name] })))
const ModelView = addonView('ModelView'), SheetView = addonView('SheetView'), TexView = addonView('TexView'), MusicView = addonView('MusicView'),
  MoleculeView = addonView('MoleculeView'), MediaView = addonView('MediaView'), NotebookView = addonView('NotebookView'),
  KicadView = addonView('KicadView'), GerberView = addonView('GerberView'), MapView = addonView('MapView')
// Kinds added later, shown the way each one's own app shows it (viewers/MoreViews.tsx).
const moreView = <K extends string>(name: K) => lazy(() => import('./MoreViews').then(m => ({ default: (m as unknown as Record<K, React.ComponentType<{ file: File }>>)[name] })))
export const ZimView = moreView('ZimView'), FileView = moreView('FileView'), ArchiveView = moreView('ArchiveView'), EmailView = moreView('EmailView'),
  FontView = moreView('FontView'), PictureView = moreView('PictureView'), DataView = moreView('DataView'), LockedView = moreView('LockedView')

const NotebookSectionView = lazy(() => import('./OfficeViews').then(m => ({ default: m.NotebookView }))), ProjectView = lazy(() => import('./OfficeViews').then(m => ({ default: m.ProjectView })))
export function viewerFor(name: string) {
  const ext = extensionOf(name)
  if (ext === 'pdf') return PdfView
  if (PICTURE_EXTENSIONS.includes(ext)) return ImageView
  if (['epub', 'mobi', 'azw', 'azw3', 'kf8', 'fb2', 'fbz', 'cbz', 'cbr', 'cb7', 'cbt'].includes(ext)) return BookView
  if (KINDS.document.includes(ext)) return OfficeView
  if (KINDS.turned.includes(ext)) return TurnedView
  if (KINDS.slides.includes(ext)) return PptView
  if (ext === 'djvu' || ext === 'djv') return DjvuView
  if (['txt', 'md', 'markdown', 'html', 'htm'].includes(ext)) return TextView
  if (ext === 'web') return WebView
  if (ext === 'amf') return AmfView
  if (KINDS.model.includes(ext)) return ModelView
  if (KINDS.sheet.includes(ext)) return SheetView
  if (KINDS.tex.includes(ext)) return TexView
  if (KINDS.music.includes(ext)) return MusicView
  if (KINDS.molecule.includes(ext)) return MoleculeView
  if (KINDS.audio.includes(ext) || KINDS.video.includes(ext)) return MediaView
  if (KINDS.notebook.includes(ext)) return NotebookView
  if (KINDS.kicad.includes(ext)) return KicadView
  if (KINDS.map.includes(ext)) return MapView
  if (ext === 'gbr') return GbrView
  if (KINDS.gerber.includes(ext)) return GerberView
  if (KINDS.zim.includes(ext)) return ZimView
  if (KINDS.archive.includes(ext)) return ArchiveView
  if (KINDS.email.includes(ext)) return EmailView
  if (KINDS.font.includes(ext)) return FontView
  if (KINDS.picture.includes(ext)) return PictureView
  if (KINDS.data.includes(ext)) return DataView
  if (KINDS.locked.includes(ext)) return LockedView
  if (KINDS.diagram.includes(ext)) return DiagramView
  if (KINDS.dxf.includes(ext)) return DxfView
  if (KINDS.midi.includes(ext)) return MidiView
  if (KINDS.sqlite.includes(ext)) return SqliteView
  if (KINDS.contacts.includes(ext)) return ContactsView
  if (KINDS.calendar.includes(ext)) return CalendarView
  if (KINDS.subtitles.includes(ext)) return SubtitleView
  if (KINDS.references.includes(ext)) return ReferencesView
  if (KINDS.program.includes(ext)) return ProgramView
  if (KINDS.shortcut.includes(ext)) return ShortcutView
  if (KINDS.savedPage.includes(ext)) return SavedPageView
  if (KINDS.torrent.includes(ext)) return TorrentView
  if (KINDS.plist.includes(ext)) return PlistView
  if (KINDS.numpy.includes(ext)) return NumpyView
  if (KINDS.iwork.includes(ext)) return IworkView
  if (KINDS.access.includes(ext)) return AccessView
  if (KINDS.dicom.includes(ext)) return DicomView
  if (KINDS.hdf.includes(ext)) return DataTreeView
  if (KINDS.guitar.includes(ext)) return GuitarProView
  if (KINDS.abc.includes(ext)) return AbcView
  if (KINDS.xps.includes(ext)) return XpsView
  if (KINDS.dwg.includes(ext)) return DwgView
  if (KINDS.bpmn.includes(ext)) return BpmnView
  if (KINDS.pgp.includes(ext)) return PgpView
  if (KINDS.chm.includes(ext)) return ChmView
  if (KINDS.onenote.includes(ext)) return NotebookSectionView
  if (KINDS.project.includes(ext)) return ProjectView
  if (KINDS.cert.includes(ext)) return CertificateView
  if (KINDS.mindmap.includes(ext)) return MindMapView
  if (KINDS.playlist.includes(ext)) return PlaylistView
  if (KINDS.illustrator.includes(ext)) return IllustratorView
  if (KINDS.flash.includes(ext)) return FlashView
  if (KINDS.tracker.includes(ext)) return TrackerView
  if (KINDS.postscript.includes(ext)) return PostScriptView
  if (KINDS.pst.includes(ext)) return PstView
  if (KINDS.odp.includes(ext) || KINDS.odg.includes(ext)) return OdpView
  // Source code, configuration and text last, so no other kind's ending is taken (and files known by their whole name, such as Makefile).
  if (languageOf(name)) return CodeView
  return null
}

const structuredView = <K extends string>(name: K) => lazy(() => import('./StructuredViews').then(m => ({ default: (m as unknown as Record<K, React.ComponentType<{ file: File }>>)[name] })))
const DiagramView = structuredView('DiagramView'), DxfView = structuredView('DxfView'), MidiView = structuredView('MidiView'), SqliteView = structuredView('SqliteView'),
  ContactsView = structuredView('ContactsView'), CalendarView = structuredView('CalendarView'), SubtitleView = structuredView('SubtitleView'), ReferencesView = structuredView('ReferencesView')

const smallView = <K extends string>(name: K) => lazy(() => import('./SmallViews').then(m => ({ default: (m as unknown as Record<K, React.ComponentType<{ file: File }>>)[name] })))
const ProgramView = smallView('ProgramView'), ShortcutView = smallView('ShortcutView'), SavedPageView = smallView('SavedPageView'), TorrentView = smallView('TorrentView'),
  PlistView = smallView('PlistView'), NumpyView = smallView('NumpyView'), IworkView = smallView('IworkView'),
  MindMapView = smallView('MindMapView'), PlaylistView = smallView('PlaylistView'), IllustratorView = smallView('IllustratorView')

const readerView = <K extends string>(name: K) => lazy(() => import('./ReaderViews').then(m => ({ default: (m as unknown as Record<K, React.ComponentType<{ file: File }>>)[name] })))
const AccessView = readerView('AccessView'), DicomView = readerView('DicomView'), DataTreeView = readerView('DataTreeView'), GuitarProView = readerView('GuitarProView'),
  AbcView = readerView('AbcView'), XpsView = readerView('XpsView'), DwgView = readerView('DwgView'), BpmnView = readerView('BpmnView'), PgpView = readerView('PgpView'), ChmView = readerView('ChmView'), CertificateView = readerView('CertificateView')

const playerView = <K extends string>(name: K) => lazy(() => import('./PlayerViews').then(m => ({ default: (m as unknown as Record<K, React.ComponentType<{ file: File }>>)[name] })))
const FlashView = playerView('FlashView'), TrackerView = playerView('TrackerView'), PostScriptView = playerView('PostScriptView'), PstView = playerView('PstView')

// Every file opens: one Sidepage has no viewer for shows what it is and what is inside it.
export const viewerOrAny = (name: string) => viewerFor(name) ?? FileView
