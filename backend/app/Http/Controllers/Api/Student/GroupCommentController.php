<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\GroupComment;
use App\Models\GroupPost;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GroupCommentController extends Controller
{
    use ApiResponse;

    public function index(int $postId): JsonResponse
    {
        GroupPost::findOrFail($postId);

        $comments = GroupComment::where('post_id', $postId)
            ->whereNull('parent_id')
            ->with(['author:id,name', 'replies.author:id,name'])
            ->orderBy('created_at')
            ->get()
            ->map(fn ($c) => $this->commentData($c));

        return $this->successResponse($comments);
    }

    public function store(Request $request, int $postId): JsonResponse
    {
        GroupPost::findOrFail($postId);
        $request->validate(['body' => 'required|string|max:1000']);

        $comment = GroupComment::create([
            'post_id'   => $postId,
            'author_id' => auth()->id(),
            'body'      => $request->body,
        ]);

        return $this->successResponse(
            $this->commentData($comment->load('author:id,name')),
            null, 201
        );
    }

    public function storeReply(Request $request, int $commentId): JsonResponse
    {
        $parent = GroupComment::findOrFail($commentId);
        $request->validate(['body' => 'required|string|max:1000']);

        $reply = GroupComment::create([
            'post_id'   => $parent->post_id,
            'parent_id' => $parent->id,
            'author_id' => auth()->id(),
            'body'      => $request->body,
        ]);

        return $this->successResponse(
            $this->commentData($reply->load('author:id,name')),
            null, 201
        );
    }

    private function commentData(GroupComment $c): array
    {
        return [
            'id'         => $c->id,
            'body'       => $c->body,
            'author'     => $c->author ? ['id' => $c->author->id, 'name' => $c->author->name] : null,
            'created_at' => $c->created_at?->toISOString(),
            'replies'    => $c->relationLoaded('replies')
                ? $c->replies->map(fn ($r) => $this->commentData($r))->values()
                : [],
        ];
    }
}
