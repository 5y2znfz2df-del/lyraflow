//! LyraFlow 桌面壳。
//!
//! 前端（React + Canvas 歌词渲染）运行在 WebView2 里，Rust 侧只负责
//! 「文件系统 + 原生窗口」这些 Web 做不到的事情：
//!   - scan_library：扫描用户点名的目录，找到音频与同名歌词
//!   - read_text_file：读取 LRC / TTML（前端解析）
//!   - pick_library_folder：原生选目录对话框
//!
//! 不联网、不上传、不扫描全盘。音频解码在 v0.3 之后才搬到 Rust（symphonia + cpal）。

use serde::Serialize;
use std::path::Path;

const AUDIO_EXTENSIONS: [&str; 8] = ["mp3", "flac", "m4a", "aac", "wav", "ogg", "opus", "wma"];
const LYRIC_EXTENSIONS: [&str; 3] = ["lrc", "ttml", "xml"];

#[derive(Debug, Serialize)]
pub struct AudioFile {
    /// 绝对路径
    pub path: String,
    /// 文件名（不含扩展名）
    pub name: String,
    pub extension: String,
    /// 同目录同名歌词文件（.lrc / .ttml），可能没有
    pub lyrics_path: Option<String>,
    /// 同目录封面（cover/folder/front），可能没有
    pub cover_path: Option<String>,
    pub size: u64,
}

#[derive(Debug, Serialize)]
pub struct ScanResult {
    pub root: String,
    pub files: Vec<AudioFile>,
    pub lyrics_found: usize,
    /// 扫描被截断（目录过大）时为 true
    pub truncated: bool,
}

fn extension_of(path: &Path) -> Option<String> {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
}

fn find_sidecar_lyrics(audio: &Path) -> Option<String> {
    let parent = audio.parent()?;
    let stem = audio.file_stem()?.to_str()?;
    for ext in LYRIC_EXTENSIONS {
        for candidate_ext in [ext.to_string(), ext.to_ascii_uppercase()] {
            let candidate = parent.join(format!("{stem}.{candidate_ext}"));
            if candidate.is_file() {
                return Some(candidate.to_string_lossy().to_string());
            }
        }
    }
    None
}

/// 同目录封面：cover / folder / front / album，常见图片扩展名。
fn find_cover(audio: &Path) -> Option<String> {
    let parent = audio.parent()?;
    for stem in ["cover", "folder", "front", "album", "artwork"] {
        for ext in ["jpg", "jpeg", "png", "webp"] {
            for name in [format!("{stem}.{ext}"), format!("{stem}.{}", ext.to_ascii_uppercase())] {
                let candidate = parent.join(&name);
                if candidate.is_file() {
                    return Some(candidate.to_string_lossy().to_string());
                }
            }
        }
    }
    None
}

#[tauri::command]
fn scan_library(dir: String, limit: Option<usize>) -> Result<ScanResult, String> {
    let root = Path::new(&dir);
    if !root.is_dir() {
        return Err(format!("目录不存在或不可读：{dir}"));
    }

    let max = limit.unwrap_or(5000).max(1);
    let mut files = Vec::new();
    let mut truncated = false;

    for entry in walkdir::WalkDir::new(root)
        .max_depth(4)
        .follow_links(false)
        .into_iter()
        .filter_map(Result::ok)
    {
        if !entry.file_type().is_file() {
            continue;
        }
        let path = entry.path();
        let Some(ext) = extension_of(path) else { continue };
        if !AUDIO_EXTENSIONS.contains(&ext.as_str()) {
            continue;
        }
        if files.len() >= max {
            truncated = true;
            break;
        }
        let meta = entry.metadata().ok();
        files.push(AudioFile {
            path: path.to_string_lossy().to_string(),
            name: path
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default(),
            extension: ext,
            lyrics_path: find_sidecar_lyrics(path),
            cover_path: find_cover(path),
            size: meta.map(|m| m.len()).unwrap_or(0),
        });
    }

    files.sort_by(|a, b| a.path.to_lowercase().cmp(&b.path.to_lowercase()));
    let lyrics_found = files.iter().filter(|f| f.lyrics_path.is_some()).count();

    Ok(ScanResult {
        root: root.to_string_lossy().to_string(),
        files,
        lyrics_found,
        truncated,
    })
}

#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    let p = Path::new(&path);
    if !p.is_file() {
        return Err(format!("文件不存在：{path}"));
    }
    let bytes = std::fs::read(p).map_err(|e| format!("读取失败：{e}"))?;
    Ok(String::from_utf8_lossy(&bytes).to_string())
}

#[tauri::command]
fn pick_library_folder(app: tauri::AppHandle) -> Option<String> {
    use tauri_plugin_dialog::DialogExt;
    app.dialog()
        .file()
        .blocking_pick_folder()
        .and_then(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            scan_library,
            read_text_file,
            pick_library_folder
        ])
        .run(tauri::generate_context!())
        .expect("error while running LyraFlow");
}
