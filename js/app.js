class UI {
    static addImage(path, place, city, state) {
        const list = document.querySelector('#image-list');
        const row = document.createElement('div');
        row.setAttribute('class', 'col-12 col-md-6 col-lg-3');
        row.innerHTML = `
            <div class="portfolio-content">
                <figure>
                    <img src="images/${path}.jpg">
                </figure>

                <div class="entry-content flex flex-column align-items-center justify-content-center">
                    <h3>${place}</h3>
                    <ul class="flex flex-wrap justify-content-center">
                        <li class="image-description">${city} </li>
                        <li class="image-description">${state}</li>
                    </ul>
                </div>
            </div>
        `;
        list.appendChild(row);
    }
}
// UI.addImage('2019FEB_ORLANDO/1','Universal Studio','Orlando','FL');
UI.addImage('2019FEB_ORLANDO/2','Universal Studio','Orlando','FL');
// UI.addImage('2019FEB_ORLANDO/3','Universal Studio','Orlando','FL');
// UI.addImage('2019FEB_ORLANDO/4','Walt Disney World','Orlando','FL');
// UI.addImage('2019FEB_ORLANDO/5','Walt Disney World','Orlando','FL');

// UI.addImage('CORNELL/1','Cornell','Ithaca','NY');
// UI.addImage('CORNELL/2','Cornell','Ithaca','NY');
// UI.addImage('CORNELL/3','Cornell','Ithaca','NY');
// UI.addImage('CORNELL/4','Cornell','Ithaca','NY');
// UI.addImage('CORNELL/5','The Greek Peak','Cortland','NY');
// UI.addImage('CORNELL/7','Time Square','New York City','NY');

UI.addImage('CORNELL/6','Tybee Island','Savannah','GA');

// UI.addImage('2018CRUISE/1','Labadee','Haiti','');
// UI.addImage('2018CRUISE/2','Labadee','Haiti','');
// UI.addImage('2018CRUISE/3','Mar Caribe','Mexico','');
// UI.addImage('2018CRUISE/4','Labadee','Haiti','');
// UI.addImage('2018CRUISE/5','Labadee','Haiti','');
// UI.addImage('2018CRUISE/6','Saint Ann','Jamaica','');
// UI.addImage('2018CRUISE/7','Saint Ann','Jamaica','');
// UI.addImage('2018CRUISE/8','Saint Ann','Jamaica','');
// UI.addImage('2018CRUISE/9','Caribbean Sea','Middle of Nowhere','');
// UI.addImage('2018CRUISE/10','Saint Ann','Jamaica','');
// UI.addImage('2018CRUISE/11','Saint Ann','Jamaica','');
// UI.addImage('2018CRUISE/12','Port Cozumel','Mexico','');
// UI.addImage('2018CRUISE/13','Chichén Itzá','Mexico','');
// UI.addImage('2018CRUISE/14','A towel creature','On the cruise','');

// UI.addImage('2017DEC_LA/1','Santa Monica Beach','Los Angeles','CA');
// UI.addImage('2017DEC_LA/2','Sunset@Santa Monica','Los Angeles','CA');
// UI.addImage('2017DEC_LA/3','Santa Monica Beach','Los Angeles','CA');
// UI.addImage('2017DEC_LA/4','Malibu','Los Angeles','CA');
// UI.addImage('2017DEC_LA/5','The Getty','Los Angeles','CA');
// UI.addImage('2017DEC_LA/6','The Horseshoe Bend','Page','AZ');
// UI.addImage('2017DEC_LA/7','Lake Powell','Page','AZ');
// UI.addImage('2017DEC_LA/8','The Antelope Canyon','Page','AZ');
// UI.addImage('2017DEC_LA/9','Malibu','Los Angeles','CA');
// UI.addImage('2017DEC_LA/10','USS Midway Museum','San Diego','CA');
// UI.addImage('2017DEC_LA/11','\'Irises\'','Los Angeles','CA');

// UI.addImage('2017SUMMER_JP/1','Oyamadai','Tokyo','Japan');
// UI.addImage('2017SUMMER_JP/2','Rakuten HQ','Tokyo','Japan');
// UI.addImage('2017SUMMER_JP/3','Futako-Tamagawa','Tokyo','Japan');
// UI.addImage('2017SUMMER_JP/4','Tokyo Nightview','Tokyo','Japan');
// UI.addImage('2017SUMMER_JP/5','Tokyo Sky Tree','Tokyo','Japan');
// UI.addImage('2017SUMMER_JP/6','Minato Mirai','Yokohama','Japan');
// UI.addImage('2017SUMMER_JP/7','Ginza','Tokyo','Japan');
// UI.addImage('2017SUMMER_JP/8','Chukagai','Yokohama','Japan');
// UI.addImage('2017SUMMER_JP/9','Kaigandori','Yokohama','Japan');
// UI.addImage('2017SUMMER_JP/10','Kaigandori','Yokohama','Japan');
// UI.addImage('2017SUMMER_JP/11','Imperial Palace','Tokyo','Japan');
// UI.addImage('2017SUMMER_JP/12','Odaiba','Tokyo','Japan');
// UI.addImage('2017SUMMER_JP/13','Odaiba','Tokyo','Japan');
