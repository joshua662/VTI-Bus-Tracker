<p>Hello {{  $username }},</p>

<p>Your account has been created. Use the credentials to sign in:</p>

<ul>
    <li><strong>Username:</>strong> {{  $username }}</li>
    <li><strong>Password:</>strong> {{  $plainPassword }}</li>
</ul>

<p><a href="{{  $loginUrl }}">Log in to your account</a></p>
