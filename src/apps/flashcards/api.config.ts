/**
 * Endpoint of the private Flashcards decks (AWS Lambda function URL, stack "InterviewCards" in
 * ~/workspace/interview-cards/infra). Not a secret: without a passkey-signed request it serves nothing
 * but single-use challenges.
 */
export const API_URL = 'https://hpiba42vsmrx4mugj6wefd7djm0rgnfp.lambda-url.us-west-2.on.aws/';
