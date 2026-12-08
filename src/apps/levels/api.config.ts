/**
 * Public, read-only endpoint of the stock-levels daily job (AWS Lambda function URL, stack "StockLevels"
 * in ~/workspace/stock-levels/infra). Not a secret: it only serves the latest levels and update status.
 */
export const API_URL = 'https://rzcsqdsuh5gqxthxzh6a37vdce0cgpra.lambda-url.us-west-2.on.aws/';
