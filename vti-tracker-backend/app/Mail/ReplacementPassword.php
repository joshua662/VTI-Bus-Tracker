<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

class ReplacementPassword extends Mailable
{
    public function __construct(public string $password) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Your new VTI Bus Tracker password');
    }

    public function content(): Content
    {
        return new Content(view: 'emails.replacement-password');
    }
}
