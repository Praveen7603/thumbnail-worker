import express from "express";
import multer from "multer";
import { exec } from "child_process";
import fs from "fs";
import { createClient } from "@supabase/supabase-js";
import cors from "cors";

const app = express();
app.use(cors({ origin: "*" }));

const upload = multer({ dest: "uploads/" });

const supabase = createClient(
  "https://miaqbryhxfhwmipqjvvx.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1pYXFicnloeGZod21pcHFqdnZ4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MDEwNDcxMSwiZXhwIjoyMDg1NjgwNzExfQ.KUcpOhIszATTi6E7trl8wTPPwxS6Fm7XbjYEVAVqAn4"
);


app.post("/upload", upload.single("video"), (req, res) => {
  const videoPath = req.file.path;
  const videoName = req.file.originalname;
  const videoId = Date.now().toString();
  const thumbDir = `thumbnails/${videoId}`;

  fs.mkdirSync(thumbDir, { recursive: true });

  // 1️⃣ Generate thumbnails (1 per second)
  const command = `ffmpeg -i "${videoPath}" -vf fps=1 "${thumbDir}/thumb_%04d.jpg"`;

  exec(command, async (err) => {
    if (err) {
      console.error("FFmpeg error:", err);
      return res.status(500).json({ success: false, error: "FFmpeg error" });
    }

    try {
      // 2️⃣ Upload video to Supabase Storage
      const videoBuffer = fs.readFileSync(videoPath);
      const { data: videoUpload, error: videoErr } =
        await supabase.storage
          .from("videos")
          .upload(`videos/${videoId}_${videoName}`, videoBuffer, {
            contentType: "video/mp4",
            upsert: true,
          });

      if (videoErr) throw videoErr;

      const videoUrl = supabase.storage
        .from("videos")
        .getPublicUrl(videoUpload.path).data.publicUrl;

      // 3️⃣ Upload thumbnails
      const files = fs.readdirSync(thumbDir);
      for (const file of files) {
        const buffer = fs.readFileSync(`${thumbDir}/${file}`);
        await supabase.storage
          .from("video-thumbnails")
          .upload(`${videoId}/${file}`, buffer, {
            contentType: "image/jpeg",
            upsert: true,
          });
      }

      // 4️⃣ Cleanup temp files
      fs.unlinkSync(videoPath);

      // 5️⃣ Send response
      res.json({
        success: true,
        videoUrl,
        thumbnailBase: videoId,
        thumbnailInterval: 1,
      });

    } catch (error) {
      console.error("Upload error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));