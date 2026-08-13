<?php

namespace App\Console\Commands;

use App\Http\Controllers\Api\Admin\SupportingResourceController;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/**
 * Delete podcast uploads that were never claimed by a workshop.
 *
 * A podcast file is uploaded before the form that references it is saved, so closing the
 * dialog — or a crashed browser — leaves the file behind. Anything a resource actually
 * points at has already been moved out of the tmp directory by the controller, so this
 * command is confined to that one directory and cannot reach a referenced file.
 */
class PruneWorkshopAudioTmp extends Command
{
    protected $signature = 'workshops:prune-audio-tmp {--hours=24 : Delete tmp uploads older than this} {--dry-run : List what would be deleted without deleting}';

    protected $description = 'Delete unclaimed workshop podcast uploads from the audio tmp directory';

    public function handle(): int
    {
        $hours = max(1, (int) $this->option('hours'));
        $dry   = (bool) $this->option('dry-run');
        $dir   = SupportingResourceController::AUDIO_TMP_DIR;

        $disk   = Storage::disk('public');
        $cutoff = now()->subHours($hours)->getTimestamp();

        $deleted = 0;
        $freed   = 0;

        foreach ($disk->files($dir) as $path) {
            if ($disk->lastModified($path) >= $cutoff) {
                continue;
            }

            $freed += $disk->size($path);
            $deleted++;

            if ($dry) {
                $this->line("would delete: {$path}");
                continue;
            }
            $disk->delete($path);
        }

        $mb = round($freed / 1048576, 2);
        $this->info($dry
            ? "{$deleted} unclaimed upload(s) older than {$hours}h ({$mb} MB) would be deleted from {$dir}."
            : "Deleted {$deleted} unclaimed upload(s) older than {$hours}h ({$mb} MB) from {$dir}.");

        return self::SUCCESS;
    }
}
