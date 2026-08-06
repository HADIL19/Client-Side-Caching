async function getProductsByFilter(productFilter: Product) {
  const prisma = getPrismaClient();

  const whereQuery: Prisma.ProductWhereInput = {
    statusCode: DB_ROW_STATUS.ACTIVE,
  };

  if (productFilter && productFilter.productDisplayName) {
    whereQuery.productDisplayName = {
      contains: productFilter.productDisplayName,
      mode: "insensitive",
    };
  }

  const products: Product[] = await prisma.product.findMany({
    where: whereQuery,
  });

  return products;
}
// implement the decision tree: 
// 1.Form a hash with the contents of the request (i.e., the search parameters).
// 2. Check Redis to see if a value exists for the hash. 
// 3. Is there a cache hit? If data is found for the hash, it is returned; the process stops here. 
// 4. Is there a cache miss? When data is not found, it is read out of primary database and subsequently stored in Redis prior to being returned. 

const getHashKey = (_filter: Document) => {
  let retKey = "";
  if (_filter) {
    const text = JSON.stringify(_filter);
    retKey = crypto.createHash("sha256").update(text).digest("hex");
  }
  return "CACHE_ASIDE_" + retKey;
};

router.post(API.GET_PRODUCTS_BY_FILTER, async (req: Request, res: Response) => {
  const body = req.body;
  // using node-redis
  const redis = getNodeRedisClient();

  //get data from redis
  const hashKey = getHashKey(req.body);
  const cachedData = await redis.get(hashKey);
  const docArr = cachedData ? JSON.parse(cachedData) : [];

  if (docArr && docArr.length) {
    result.data = docArr;
    result.isFromCache = true;
  } else {
    // get data from primary database
    const dbData = await getProductsByFilter(body); //method shown earlier

    if (body && body.productDisplayName && dbData.length) {
      // set data in redis (no need to wait)
      redis.set(hashKey, JSON.stringify(dbData), {
        EX: 60, // cache expiration in seconds
      });
    }

    result.data = dbData;
  }

  res.send(result);
});
